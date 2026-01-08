"use client";

import { useState, useEffect } from "react";
import { Eye, EyeOff, Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CheckoutFormData } from "@/app/payment/page";
import { PricingPlan } from "@/data/pricing";
import { motion, AnimatePresence } from "motion/react";
import { signupUser } from "@/lib/melpSignup";
import { decryptText } from "@/lib/melpCrypto";
import { fetchCheckoutUrl } from "@/lib/paymentCheckout";

interface SignInStepProps {
	formData: CheckoutFormData;
	updateFormData: (updates: Partial<CheckoutFormData>) => void;
	nextStep: () => void;
	prevStep: () => void;
	allPlans: PricingPlan[];
}

export default function SignInStep({
	formData,
	updateFormData,
	nextStep,
	prevStep,
	allPlans,
}: SignInStepProps) {
	const [errors, setErrors] = useState<Record<string, string>>({});
	const [showPassword, setShowPassword] = useState(false);
	const [showConfirmPassword, setShowConfirmPassword] = useState(false);
	const [isSubmitting, setIsSubmitting] = useState(false);

	// Generate default domain from company name
	useEffect(() => {
		if (!formData.domainName && formData.companyName) {
			const suggestedDomain = formData.companyName
				.toLowerCase()
				.replace(/[^a-z0-9]/g, "")
				.slice(0, 20);
			updateFormData({ domainName: suggestedDomain });
		}
		if (!formData.username && formData.firstName) {
			const suggestedUsername = formData.firstName
				.toLowerCase()
				.replace(/[^a-z0-9]/g, "");
			updateFormData({ username: suggestedUsername });
		}
	}, []);

	// Password validation checks
	const passwordChecks = {
		length: formData.password.length >= 8,
		uppercase: /[A-Z]/.test(formData.password),
		lowercase: /[a-z]/.test(formData.password),
		number: /[0-9]/.test(formData.password),
		special: /[^A-Za-z0-9]/.test(formData.password),
	};

	const isPasswordValid = Object.values(passwordChecks).every(Boolean);

	const validateForm = () => {
		const newErrors: Record<string, string> = {};

		if (!formData.password) {
			newErrors.password = "Required";
		} else if (!isPasswordValid) {
			newErrors.password = "Password doesn't meet requirements";
		}

		if (!formData.confirmPassword) {
			newErrors.confirmPassword = "Required";
		} else if (formData.password !== formData.confirmPassword) {
			newErrors.confirmPassword = "Passwords don't match";
		}

		setErrors(newErrors);
		return Object.keys(newErrors).length === 0;
	};

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		if (validateForm()) {
			if (formData.isMelper) {
				nextStep();
				return;
			}

			const sessionId = localStorage.getItem("tempsessionId") ?? "";
			const fullName = `${formData.firstName} ${formData.surname}`.trim();
			setIsSubmitting(true);
			try {
				const response = await signupUser({
					email: formData.email,
					password: formData.password,
					fullname: fullName,
					sessionId,
					jobTitle: formData.jobTitle,
					companyName: formData.companyName,
					cityId: formData.cityId,
					departmentName: formData.departmentName,
					departmentId: formData.departmentId,
					userType: formData.userType,
				});
				let decryptedPayload:
					| {
							status?: string;
							message?: string;
							messagecode?: string;
							action?: string;
							melpid?: string;
					  }
					| null = null;
				try {
					if ((response as { data?: string }).data) {
						const decrypted = decryptText(
							(response as { data: string }).data
						);
						console.log("melpsignup decrypted data:", decrypted);
						decryptedPayload = JSON.parse(
							decrypted
						) as typeof decryptedPayload;
					}
				} catch (error) {
					console.log("melpsignup decrypt failed:", error);
				}

				if (
					(decryptedPayload && decryptedPayload.status !== "SUCCESS") ||
					response.status !== "SUCCESS"
				) {
					setErrors({
						form:
							decryptedPayload?.message ||
							response.message ||
							"Signup failed",
					});
					return;
				}
				if (decryptedPayload) {
					localStorage.removeItem("melpuserinfo");
					localStorage.removeItem("usersessiondata");
					localStorage.removeItem("extension");
					localStorage.removeItem("registedon");
					document.cookie = "adminstatus=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/";
					localStorage.setItem("melpuserinfo", JSON.stringify(decryptedPayload));
					localStorage.setItem("usersessiondata", JSON.stringify(decryptedPayload));
					if ((decryptedPayload as { extension?: string }).extension) {
						localStorage.setItem(
							"extension",
							(decryptedPayload as { extension: string }).extension
						);
					}
					if ((decryptedPayload as { registedon?: string }).registedon) {
						localStorage.setItem(
							"registedon",
							(decryptedPayload as { registedon: string }).registedon
						);
					}
					if (
						(decryptedPayload as { adminstatus?: number }).adminstatus !==
						undefined
					) {
						document.cookie = `adminstatus=${
							(decryptedPayload as { adminstatus: number }).adminstatus
						}; path=/`;
					}
				}
				if (response.token) {
					localStorage.setItem("melpAuthToken", response.token);
				}

				const paymentBase = process.env.NEXT_PUBLIC_PAYMENT_API_BASE ?? "";
				const adminId = decryptedPayload?.melpid ?? response.userId ?? "";
				const packageId = formData.packageId || formData.planId;
				if (paymentBase && adminId && packageId) {
					try {
						const detailResponse = await fetch(
							`${paymentBase}/checkout/detail/${adminId}/${packageId}`
						);
						const detailPayload = await detailResponse.json();
						console.log("Checkout detail response:", detailPayload);
						if (detailPayload?.status === "FAILURE") {
							window.alert(
								detailPayload.message || "Unable to proceed to checkout"
							);
							window.location.reload();
							return;
						}
						if (detailPayload?.data) {
							window.location.href = detailPayload.data as string;
							return;
						}
						if (detailPayload?.status === "SUCCESS") {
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
				}

				nextStep();
			} catch (error) {
				setErrors({
					form: (error as Error).message || "Signup failed",
				});
			} finally {
				setIsSubmitting(false);
			}
		}
	};

	const PasswordCheck = ({
		valid,
		label,
	}: {
		valid: boolean;
		label: string;
	}) => (
		<motion.div
			initial={{ opacity: 0, x: -4 }}
			animate={{ opacity: 1, x: 0 }}
			className="flex items-center gap-1.5"
		>
			{valid ? (
				<Check className="w-3 h-3 text-green-500" />
			) : (
				<X className="w-3 h-3 text-muted-foreground" />
			)}
			<span
				className={`text-[10px] ${
					valid ? "text-green-600 dark:text-green-400" : "text-muted-foreground"
				}`}
			>
				{label}
			</span>
		</motion.div>
	);

	return (
		<form onSubmit={handleSubmit}>
			<motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
				<h2 className="text-xl font-semibold text-foreground mb-1">
					Create your login
				</h2>
				<p className="text-sm text-muted-foreground mb-5">
					This is how you&apos;ll sign in to Melp.
				</p>
			</motion.div>

			{/* Domain removed */}

			{/* Password */}
			<motion.div
				initial={{ opacity: 0, y: 8 }}
				animate={{ opacity: 1, y: 0 }}
				transition={{ delay: 0.15 }}
				className="mb-4"
			>
				<Label className="text-xs mb-1.5">Password</Label>
				<div className="relative max-w-xs">
					<Input
						type={showPassword ? "text" : "password"}
						value={formData.password}
						onChange={(e) => updateFormData({ password: e.target.value })}
						className={`pr-9 ${errors.password ? "border-destructive" : ""}`}
						placeholder="Create a password"
					/>
					<button
						type="button"
						onClick={() => setShowPassword(!showPassword)}
						className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
					>
						{showPassword ? (
							<EyeOff className="h-4 w-4" />
						) : (
							<Eye className="h-4 w-4" />
						)}
					</button>
				</div>

				{/* Password Requirements */}
				<AnimatePresence>
					{formData.password && (
						<motion.div
							initial={{ opacity: 0, height: 0 }}
							animate={{ opacity: 1, height: "auto" }}
							exit={{ opacity: 0, height: 0 }}
							className="mt-2 flex flex-wrap gap-x-4 gap-y-1"
						>
							<PasswordCheck valid={passwordChecks.length} label="8+ chars" />
							<PasswordCheck
								valid={passwordChecks.uppercase}
								label="Uppercase"
							/>
							<PasswordCheck
								valid={passwordChecks.lowercase}
								label="Lowercase"
							/>
							<PasswordCheck valid={passwordChecks.number} label="Number" />
							<PasswordCheck
								valid={passwordChecks.special}
								label="Special"
							/>
						</motion.div>
					)}
				</AnimatePresence>

				{errors.password && !formData.password && (
					<p className="mt-1 text-[10px] text-destructive">{errors.password}</p>
				)}
			</motion.div>

			{/* Confirm Password */}
			<motion.div
				initial={{ opacity: 0, y: 8 }}
				animate={{ opacity: 1, y: 0 }}
				transition={{ delay: 0.2 }}
				className="mb-6"
			>
				<Label className="text-xs mb-1.5">Confirm password</Label>
				<div className="relative max-w-xs">
					<Input
						type={showConfirmPassword ? "text" : "password"}
						value={formData.confirmPassword}
						onChange={(e) =>
							updateFormData({ confirmPassword: e.target.value })
						}
						className={`pr-9 ${
							errors.confirmPassword ? "border-destructive" : ""
						}`}
						placeholder="Confirm your password"
					/>
					<button
						type="button"
						onClick={() => setShowConfirmPassword(!showConfirmPassword)}
						className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
					>
						{showConfirmPassword ? (
							<EyeOff className="h-4 w-4" />
						) : (
							<Eye className="h-4 w-4" />
						)}
					</button>
				</div>
				{errors.confirmPassword && (
					<p className="mt-1 text-[10px] text-destructive">
						{errors.confirmPassword}
					</p>
				)}

				{/* Match indicator */}
				{formData.confirmPassword && formData.password && (
					<motion.div
						initial={{ opacity: 0 }}
						animate={{ opacity: 1 }}
						className="mt-1.5 flex items-center gap-1"
					>
						{formData.password === formData.confirmPassword ? (
							<>
								<Check className="w-3 h-3 text-green-500" />
								<span className="text-[10px] text-green-600 dark:text-green-400">
									Passwords match
								</span>
							</>
						) : (
							<>
								<X className="w-3 h-3 text-destructive" />
								<span className="text-[10px] text-destructive">
									Passwords don&apos;t match
								</span>
							</>
						)}
					</motion.div>
				)}
			</motion.div>

			{errors.form && (
				<p className="mb-3 text-[10px] text-destructive">{errors.form}</p>
			)}

			{/* Action Buttons */}
			<motion.div
				initial={{ opacity: 0, y: 8 }}
				animate={{ opacity: 1, y: 0 }}
				transition={{ delay: 0.25 }}
				className="flex gap-2"
			>
				<Button
					variant="brand-primary"
					type="submit"
					disabled={isSubmitting}
					className="h-10"
				>
					{isSubmitting ? "Creating account..." : "Continue"}
				</Button>
				<Button
					type="button"
					variant="outline"
					onClick={prevStep}
					disabled={isSubmitting}
					className="h-10"
				>
					Back
				</Button>
			</motion.div>
		</form>
	);
}
