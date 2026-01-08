"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import ConfirmationStep from "@/components/payment/steps/ConfirmationStep";
import { CheckoutFormData } from "@/app/payment/page";

export default function PaymentSuccessPage({
	params,
}: {
	params: { subscriptionId?: string; melpId?: string };
}) {
	const routeParams = useParams<{ subscriptionId?: string; melpId?: string }>();
	const subscriptionId =
		params.subscriptionId ||
		routeParams?.subscriptionId ||
		window.location.pathname.split("/")[3] ||
		"";
	const melpId =
		params.melpId ||
		routeParams?.melpId ||
		window.location.pathname.split("/")[4] ||
		"";
	const [userEmail, setUserEmail] = useState<string | null>(null);
	const [formData, setFormData] = useState<CheckoutFormData>({
		planId: "plus",
		numberOfUsers: 1,
		subscriptionLength: "1-year",
		billingFrequency: "yearly",
		packageId: undefined,
		billingCycle: undefined,
		checkoutId: undefined,
		minQuantity: undefined,
		maxQuantity: undefined,
		email: "",
		firstName: "",
		middleName: "",
		surname: "",
		companyName: "",
		companySize: "",
		businessPhone: "",
		jobTitle: "",
		departmentName: "",
		departmentId: "",
		userType: "",
		addressLine1: "",
		addressLine2: "",
		addressLine3: "",
		townCity: "",
		state: "",
		postcode: "",
		country: "",
		cityId: "",
		hasWebsite: "",
		acceptMarketing: true,
		acceptPartnerMarketing: false,
		username: "",
		domainName: "",
		password: "",
		confirmPassword: "",
		cardNumber: "",
		securityCode: "",
		expirationMonth: "",
		expirationYear: "",
		nameOnCard: "",
		billingAddressLine1: "",
		billingAddressLine2: "",
		billingTownCity: "",
		billingState: "",
		billingPostcode: "",
		billingCountry: "",
		isMelper: true,
	});
	const [invoiceUrl, setInvoiceUrl] = useState<string | null>(null);
	const [statusMessage, setStatusMessage] = useState<string | null>(null);
	const [isLoading, setIsLoading] = useState(true);

	useEffect(() => {
		const storedEmail = localStorage.getItem("useremail");
		setUserEmail(storedEmail);
		if (storedEmail) {
			setFormData((prev) => ({ ...prev, email: storedEmail }));
		}
	}, []);

	useEffect(() => {
		const fetchStatus = async () => {
			const base = process.env.NEXT_PUBLIC_PAYMENT_API_BASE ?? "";
			if (!base) {
				setStatusMessage("Missing payment base URL");
				setIsLoading(false);
				return;
			}
			if (!subscriptionId || !melpId) {
				setStatusMessage("Missing subscription identifiers");
				setIsLoading(false);
				return;
			}
			try {
				const response = await fetch(
					`${base}/success/${subscriptionId}/${melpId}`
				);
				const payload = await response.json();
				console.log("Payment success status response:", payload);
				if (payload?.status === "SUCCESS") {
					setStatusMessage(null);
					if (payload?.data?.invoiceUrl) {
						setInvoiceUrl(payload.data.invoiceUrl);
					}
				} else {
					setStatusMessage(payload?.message || "Unable to confirm payment");
				}
			} catch (error) {
				setStatusMessage(
					(error as Error).message || "Unable to confirm payment"
				);
			} finally {
				setIsLoading(false);
			}
		};

		void fetchStatus();
	}, [melpId, subscriptionId]);

	return (
		<div className="min-h-screen bg-background flex items-center justify-center px-4">
			<div className="w-full max-w-xl rounded-lg border bg-card p-6">
				<ConfirmationStep
					formData={formData}
					selectedPlan={null}
					invoiceUrl={invoiceUrl}
				/>
				{isLoading && (
					<p className="text-xs text-muted-foreground mt-4">
						Confirming payment details...
					</p>
				)}
				{statusMessage && (
					<p className="text-xs text-destructive mt-2">{statusMessage}</p>
				)}
			</div>
		</div>
	);
}
