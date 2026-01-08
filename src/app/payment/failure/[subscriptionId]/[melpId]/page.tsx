"use client";

import { useParams } from "next/navigation";
import ConfirmationStep from "@/components/payment/steps/ConfirmationStep";
import { CheckoutFormData } from "@/app/payment/page";
import { useEffect, useState } from "react";

export default function PaymentFailurePage({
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
		subscriptionPlanId: undefined,
	});

	useEffect(() => {
		const storedEmail = localStorage.getItem("useremail");
		if (storedEmail) {
			setFormData((prev) => ({ ...prev, email: storedEmail }));
		}
	}, []);

	return (
		<div className="min-h-screen bg-background flex items-center justify-center px-4">
			<div className="w-full max-w-xl rounded-lg border bg-card p-6">
				<ConfirmationStep formData={formData} selectedPlan={null} variant="failure" />
			</div>
		</div>
	);
}
