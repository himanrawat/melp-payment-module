"use client";

import { useState, useEffect } from "react";
import { Mail, AlertCircle, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CheckoutFormData } from "@/app/payment/page";
import { PricingPlan } from "@/data/pricing";
import { motion } from "motion/react";
import { requestMelpSession } from "@/lib/melpSession";
import { requestOtp, verifyOtp } from "@/lib/melpOtp";
import { decryptText } from "@/lib/melpCrypto";
import { fetchCheckoutUrl } from "@/lib/paymentCheckout";

interface EmailStepProps {
	formData: CheckoutFormData;
	updateFormData: (updates: Partial<CheckoutFormData>) => void;
	nextStep: () => void;
	prevStep: () => void;
	allPlans: PricingPlan[];
}

export default function EmailStep({
	formData,
	updateFormData,
	nextStep,
	prevStep,
	allPlans,
}: EmailStepProps) {
	const [error, setError] = useState("");
	const [statusMessage, setStatusMessage] = useState("");
	const [step, setStep] = useState<"entry" | "otp">("entry");
	const [otp, setOtp] = useState("");
	const [isRequesting, setIsRequesting] = useState(false);
	const [isVerifying, setIsVerifying] = useState(false);
	const [resendCooldown, setResendCooldown] = useState(0);
	const [sessionId, setSessionId] = useState<string | null>(null);

	useEffect(() => {
		if (resendCooldown <= 0) return;
		const timer = window.setInterval(() => {
			setResendCooldown((prev) => Math.max(prev - 1, 0));
		}, 1000);
		return () => window.clearInterval(timer);
	}, [resendCooldown]);

	const validateEmail = (email: string) => {
		const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
		return emailRegex.test(email);
	};

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault();

		if (!formData.email.trim()) {
			setError("Email is required");
			return;
		}

		if (!validateEmail(formData.email)) {
			setError("Enter a valid email address");
			return;
		}

		setError("");
		setStatusMessage("");
		updateFormData({
			firstName: "",
			surname: "",
			jobTitle: "",
			departmentName: "",
			departmentId: "",
			companyName: "",
			townCity: "",
			state: "",
			country: "",
			cityId: "",
			password: "",
			confirmPassword: "",
		});
		setIsRequesting(true);
		try {
			const session = await requestMelpSession(formData.email);
			console.log("Melp Session:", session);
			setSessionId(session.sessionId);
			const response = await requestOtp(formData.email, session.sessionId);

			if (response.status !== "SUCCESS") {
				setError(response.message || "Unable to send OTP");
				setStatusMessage("");
				return;
			}
			try {
				if (response.data) {
					console.log("OTP Response:", decryptText(response.data));
				}
			} catch (error) {
				console.log("OTP decrypt failed:", error);
			}
			setError("");
			setStatusMessage(response.message || "OTP sent successfully");
			setResendCooldown(30);
			setStep("otp");
		} catch (err) {
			setError((err as Error).message || "Unable to start OTP flow");
		} finally {
			setIsRequesting(false);
		}
	};

	const handleVerify = async () => {
		if (!otp.trim()) {
			setError("OTP is required");
			return;
		}

		if (!/^[0-9]{4,8}$/.test(otp)) {
			setError("Enter a valid OTP");
			return;
		}

		const activeSessionId = sessionId ?? localStorage.getItem("tempsessionId");
		if (!activeSessionId) {
			setError("Session expired. Please restart.");
			return;
		}

		setError("");
		setStatusMessage("");
		setIsVerifying(true);
		try {
			const response = await verifyOtp({
				email: formData.email,
				otp,
				sessionId: activeSessionId,
			});
			let decryptedPayload: {
				status?: string;
				message?: string;
				messagecode?: string;
				showmessage?: boolean;
				fullname?: string;
				professionname?: string;
				phone?: string;
				cityname?: string;
				statename?: string;
				countryname?: string;
				email?: string;
				JWT_TOKEN?: string;
			} | null = null;
			try {
				if (response.data) {
					const decrypted = decryptText(response.data);
					console.log("loginwithemailotp decrypted data:", decrypted);
					decryptedPayload = JSON.parse(decrypted) as typeof decryptedPayload;
				}
			} catch (error) {
				console.log("loginwithemailotp decrypt failed:", error);
			}

			if (decryptedPayload && decryptedPayload.status !== "SUCCESS") {
				window.alert(decryptedPayload.message || "OTP verification failed");
				setStep("entry");
				setOtp("");
				return;
			}

			if (response.status !== "SUCCESS") {
				window.alert(response.message || "OTP verification failed");
				setStep("entry");
				setOtp("");
				return;
			}
			if (decryptedPayload?.JWT_TOKEN) {
				localStorage.setItem("melpAuthToken", decryptedPayload.JWT_TOKEN);
			} else if (response.token) {
				localStorage.setItem("melpAuthToken", response.token);
			}

			const isNonMelper = decryptedPayload?.nonmelper === 1;
			const shouldSkipDetails = decryptedPayload?.nonmelper === 0;

			if (decryptedPayload) {
				const fullName = decryptedPayload.fullname?.trim() ?? "";
				const [firstName, ...rest] = fullName.split(" ").filter(Boolean);
				const surname = rest.join(" ");
				updateFormData({
					firstName: firstName || formData.firstName,
					surname: surname || formData.surname,
					jobTitle: decryptedPayload.professionname || formData.jobTitle,
					townCity: decryptedPayload.cityname || formData.townCity,
					state: decryptedPayload.statename || formData.state,
					country: decryptedPayload.countryname || formData.country,
					email: decryptedPayload.email || formData.email,
					isMelper: decryptedPayload.nonmelper === 0,
					userType: decryptedPayload.usertype || formData.userType,
				});
			}
			if (shouldSkipDetails) {
				const paymentBase = process.env.NEXT_PUBLIC_PAYMENT_API_BASE ?? "";
				const adminId = decryptedPayload?.melpid ?? "";
				const packageId = formData.packageId || formData.planId;
				if (paymentBase && adminId && packageId) {
					try {
						const response = await fetch(
							`${paymentBase}/checkout/detail/${adminId}/${packageId}`
						);
						const payload = await response.json();
						console.log("Checkout detail response:", payload);
						if (payload?.status === "FAILURE") {
							window.alert(payload.message || "Unable to proceed to checkout");
							window.location.reload();
							return;
						}
						if (payload?.data) {
							window.location.href = payload.data as string;
							return;
						}
						if (payload?.status === "SUCCESS") {
							const checkoutPayload = await fetchCheckoutUrl({
								formData,
								adminId,
								allPlans,
							});
							if (checkoutPayload?.data) {
								window.location.href = checkoutPayload.data;
								return;
							}
						}
					} catch (error) {
						console.log("Checkout detail fetch failed:", error);
					}
				} else {
					console.log("Checkout detail missing inputs", {
						paymentBase,
						adminId,
						packageId,
					});
				}

				nextStep();
				nextStep();
				nextStep();
				return;
			}
			if (isNonMelper) {
				nextStep();
				return;
			}
			nextStep();
		} catch (err) {
			setError((err as Error).message || "OTP verification failed");
		} finally {
			setIsVerifying(false);
		}
	};

	const handleResend = async () => {
		const activeSessionId = sessionId ?? localStorage.getItem("tempsessionId");
		if (!activeSessionId) {
			setError("Session expired. Please restart.");
			return;
		}
		if (resendCooldown > 0) return;

		setError("");
		setStatusMessage("");
		setIsRequesting(true);
		try {
			const response = await requestOtp(formData.email, activeSessionId);
			if (response.status !== "SUCCESS") {
				setError(response.message || "Unable to resend OTP");
				return;
			}
			setStatusMessage(response.message || "OTP resent");
			setResendCooldown(30);
		} catch (err) {
			setError((err as Error).message || "Unable to resend OTP");
		} finally {
			setIsRequesting(false);
		}
	};

	const handleChangeEmail = () => {
		setStep("entry");
		setOtp("");
		setError("");
		setStatusMessage("");
	};

	if (step === "otp") {
		return (
			<motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
				<h2 className="text-xl font-semibold text-foreground mb-1">
					Enter OTP
				</h2>
				<p className="text-sm text-muted-foreground mb-5">
					We sent a code to your email.
				</p>

				<div className="p-4 rounded-lg bg-muted/30 border mb-5">
					<div className="flex items-center gap-3">
						<div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center">
							<Mail className="w-4 h-4 text-primary" />
						</div>
						<div>
							<p className="text-xs text-muted-foreground">Continue as</p>
							<p className="text-sm font-medium text-foreground">
								{formData.email}
							</p>
						</div>
					</div>
				</div>

				<div className="mb-4">
					<label className="block text-sm font-medium text-foreground mb-1.5">
						OTP
					</label>
					<input
						type="text"
						inputMode="numeric"
						value={otp}
						onChange={(e) => {
							setOtp(e.target.value.replace(/\D/g, "").slice(0, 8));
							if (error) setError("");
						}}
						placeholder="Enter OTP"
						className={`w-full rounded-lg border bg-background px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all
							${error ? "border-red-500 focus:border-red-500 focus:ring-red-500/20" : ""}
						`}
					/>
					{statusMessage && (
						<p className="mt-1.5 text-xs text-muted-foreground">
							{statusMessage}
						</p>
					)}
					{error && (
						<p className="mt-1.5 text-xs text-red-500">{error}</p>
					)}
				</div>

				<div className="flex gap-2 mb-3">
					<Button
						variant="brand-primary"
						onClick={handleVerify}
						disabled={isVerifying}
						className="h-10 gap-2"
					>
						{isVerifying ? "Verifying..." : "Verify & continue"}
						<ArrowRight className="w-3.5 h-3.5" />
					</Button>
					<Button
						variant="outline"
						onClick={handleChangeEmail}
						disabled={isVerifying}
						className="h-10"
					>
						Change email
					</Button>
				</div>

				<Button
					type="button"
					variant="ghost"
					onClick={handleResend}
					disabled={isRequesting || resendCooldown > 0}
					className="h-8 px-2 text-xs"
				>
					{resendCooldown > 0
						? `Resend in ${resendCooldown}s`
						: "Resend OTP"}
				</Button>
			</motion.div>
		);
	}

	return (
		<form onSubmit={handleSubmit}>
			<motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
				<h2 className="text-xl font-semibold text-foreground mb-1">
					Your email
				</h2>
				<p className="text-sm text-muted-foreground mb-5">
					We&apos;ll use this to set up your account.
				</p>
			</motion.div>

			{/* Email Input */}
			<motion.div
				initial={{ opacity: 0, y: 8 }}
				animate={{ opacity: 1, y: 0 }}
				transition={{ delay: 0.05 }}
				className="mb-5"
			>
				<label className="block text-sm font-medium text-foreground mb-1.5">
					Work email
				</label>
				<div className="relative max-w-sm">
					<input
						type="email"
						value={formData.email}
						onChange={(e) => {
							updateFormData({ email: e.target.value });
							if (error) setError("");
						}}
						placeholder="you@company.com"
						disabled={isRequesting}
						className={`w-full rounded-lg border bg-background px-3 py-2.5 pr-10 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all
							${error ? "border-red-500 focus:border-red-500 focus:ring-red-500/20" : ""}
						`}
					/>
					{error ? (
						<AlertCircle className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-red-500" />
					) : (
						<Mail className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
					)}
				</div>
				{error && (
					<motion.p
						initial={{ opacity: 0, y: -4 }}
						animate={{ opacity: 1, y: 0 }}
						className="mt-1.5 text-xs text-red-500"
					>
						{error}
					</motion.p>
				)}
			</motion.div>

			{/* Action Buttons */}
			<motion.div
				initial={{ opacity: 0, y: 8 }}
				animate={{ opacity: 1, y: 0 }}
				transition={{ delay: 0.1 }}
				className="flex gap-2"
			>
				<Button
					variant="brand-primary"
					type="submit"
					disabled={isRequesting}
					className="h-10"
				>
					{isRequesting ? "Sending OTP..." : "Continue"}
				</Button>
				<Button
					type="button"
					variant="outline"
					onClick={prevStep}
					disabled={isRequesting}
					className="h-10"
				>
					Back
				</Button>
			</motion.div>
		</form>
	);
}
