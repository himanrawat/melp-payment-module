"use client";

import { CheckoutFormData } from "@/app/payment/page";
import { PricingPlan } from "@/data/pricing";

const PAYMENT_BASE = process.env.NEXT_PUBLIC_PAYMENT_API_BASE ?? "";

type CheckoutResponse = {
	status?: string;
	message?: string;
	data?: string;
};

const getUnitPrice = (plan: PricingPlan | undefined, billing: string) => {
	if (!plan) return 0;
	const price =
		billing === "yearly" ? plan.yearlyPrice : plan.monthlyPrice;
	return typeof price === "number" ? price : 0;
};

export const fetchCheckoutUrl = async ({
	formData,
	adminId,
	allPlans,
}: {
	formData: CheckoutFormData;
	adminId: string;
	allPlans: PricingPlan[];
}) => {
	if (!PAYMENT_BASE) {
		throw new Error("Missing NEXT_PUBLIC_PAYMENT_API_BASE");
	}

	const plan = allPlans.find((item) => item.id === formData.planId);
	const unitPrice = getUnitPrice(plan, formData.billingFrequency);
	const billingMultiplier = formData.billingFrequency === "yearly" ? 12 : 1;
	const perUserAmount = unitPrice * billingMultiplier;
	const finalAmount = Number(perUserAmount.toFixed(2));
	const taxAmount = 1;
	const totalAmount = Number(
		(perUserAmount * formData.numberOfUsers).toFixed(2)
	);

	const packageId = formData.packageId || formData.planId;
	const sessionId = localStorage.getItem("tempsessionId") ?? "";

	const body = {
		addressLine1: formData.billingAddressLine1 || "",
		addressLine2: formData.billingAddressLine2 || "",
		adminId,
		appliedCouponId: "",
		city: formData.billingTownCity || "",
		country: formData.billingCountry || "",
		discountAmount: 0,
		discountCode: "",
		finalAmount: Number(finalAmount.toFixed(2)),
		packageId,
		postalCode: formData.billingPostcode || "",
		quantity: formData.numberOfUsers,
		recurring: true,
		sessionId,
		state: formData.billingState || "",
		subscriptionGroupId: "",
		subscriptionPlanId: formData.subscriptionPlanId || "",
		taxAmount,
		taxPercent: 0,
		taxType: "",
		totalAmount,
		validTill: Date.now() + 30 * 60 * 1000,
	};

	const response = await fetch(`${PAYMENT_BASE}/checkout/website`, {
		method: "POST",
		headers: {
			Accept: "application/json",
			"Content-Type": "application/json",
		},
		body: JSON.stringify(body),
	});

	if (!response.ok) {
		const text = await response.text();
		throw new Error(
			`Checkout request failed (${response.status}): ${text.slice(0, 120)}`
		);
	}

	const payload = (await response.json()) as CheckoutResponse;
	console.log("Checkout create response:", payload);
	return payload;
};
