"use client";

import { useState, useEffect, useMemo, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { motion, AnimatePresence } from "motion/react";
import { individualPlans, businessPlans, PricingPlan } from "@/data/pricing";
import { Sparkles } from "lucide-react";
import CheckoutLayout from "@/components/payment/CheckoutLayout";
import SubscriptionStep from "@/components/payment/steps/SubscriptionStep";
import EmailStep from "@/components/payment/steps/EmailStep";
import PersonalDetailsStep from "@/components/payment/steps/PersonalDetailsStep";
import SignInStep from "@/components/payment/steps/SignInStep";
import PaymentStep from "@/components/payment/steps/PaymentStep";
import ConfirmationStep from "@/components/payment/steps/ConfirmationStep";
import ContactSalesStep from "@/components/payment/steps/ContactSalesStep";

export interface CheckoutFormData {
	// Subscription
	planId: string;
	numberOfUsers: number;
	subscriptionLength: "1-year" | "1-month";
	billingFrequency: "yearly" | "monthly";
	packageId?: string;
	billingCycle?: "YEARLY" | "MONTHLY";
	checkoutId?: string;
	subscriptionPlanId?: string;
	minQuantity?: number;
	maxQuantity?: number;

	// Email
	email: string;

	// Personal Details
	firstName: string;
	middleName?: string;
	surname: string;
	companyName: string;
	companySize: string;
	businessPhone: string;
	jobTitle: string;
	departmentName?: string;
	departmentId?: string;
	userType?: string;
	addressLine1: string;
	addressLine2?: string;
	addressLine3?: string;
	townCity: string;
	state: string;
	postcode: string;
	country: string;
	cityId?: string;
	hasWebsite: string;
	acceptMarketing: boolean;
	acceptPartnerMarketing: boolean;

	// Sign-in
	username: string;
	domainName: string;
	password: string;
	confirmPassword: string;

	// Payment
	cardNumber: string;
	securityCode: string;
	expirationMonth: string;
	expirationYear: string;
	nameOnCard: string;
	billingAddressLine1: string;
	billingAddressLine2?: string;
	billingTownCity: string;
	billingState: string;
	billingPostcode: string;
	billingCountry: string;
	isMelper?: boolean;
}

interface ApiConstraint {
	description?: string;
	featureName?: string;
	limit?: number;
	unit?: string;
}

interface ApiSubscriptionPlan {
	billingCycle?: string;
	price?: number;
	pricePerMonth?: number;
	discountPricePerMonth?: number;
	priceId?: string;
	planid?: string;
	currencySymbol?: string;
}

interface ApiPackage {
	packageId: string;
	name: string;
	description?: string;
	constraints?: ApiConstraint[];
	subscriptionPlans?: ApiSubscriptionPlan[];
	minquantity?: number;
	maxquantity?: number;
}

interface ApiResponse {
	status?: string;
	data?: ApiPackage[] | ApiPackage;
}

const initialFormData: CheckoutFormData = {
	planId: "plus",
	numberOfUsers: 1,
	subscriptionLength: "1-year",
	billingFrequency: "yearly",
	packageId: undefined,
	billingCycle: undefined,
	checkoutId: undefined,
	subscriptionPlanId: undefined,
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
	isMelper: false,
};

const steps = [
	{ id: 1, name: "Subscription & account details", shortName: "Plan" },
	{ id: 2, name: "Email verification", shortName: "Email" },
	{ id: 3, name: "Personal details", shortName: "Details" },
	{ id: 4, name: "Sign-in details", shortName: "Sign-in" },
	{
		id: 5,
		name: "Add payment, confirm & complete order",
		shortName: "Payment",
	},
	{ id: 6, name: "Confirmation", shortName: "Complete" },
];

// Get all plans
const basePlans = [...individualPlans, ...businessPlans];
const paymentApiBase = process.env.NEXT_PUBLIC_PAYMENT_API_BASE ?? "";

const getPlanPricePerMonth = (plan?: ApiSubscriptionPlan | null) => {
	if (!plan) return null;
	if (typeof plan.discountPricePerMonth === "number") {
		return plan.discountPricePerMonth;
	}
	if (typeof plan.pricePerMonth === "number") {
		return plan.pricePerMonth;
	}
	if (typeof plan.price === "number") {
		if (plan.billingCycle?.toUpperCase() === "YEARLY") {
			return plan.price / 12;
		}
		return plan.price;
	}
	return null;
};

const mapPackageToPricingPlan = (pkg: ApiPackage): PricingPlan => {
	const yearlyPlan =
		pkg.subscriptionPlans?.find(
			(plan) => plan.billingCycle?.toUpperCase() === "YEARLY"
		) ?? null;
	const monthlyPlan =
		pkg.subscriptionPlans?.find(
			(plan) => plan.billingCycle?.toUpperCase() === "MONTHLY"
		) ?? null;

	const yearlyPrice = getPlanPricePerMonth(yearlyPlan);
	const monthlyPrice = getPlanPricePerMonth(monthlyPlan);
	const currency =
		yearlyPlan?.currencySymbol ?? monthlyPlan?.currencySymbol ?? "$";

	const features =
		pkg.constraints
			?.filter((constraint) => Boolean(constraint.description?.trim()))
			.map((constraint) => ({
				text: constraint.description?.trim() as string,
				included: true,
			})) ?? [];

	return {
		id: pkg.packageId,
		name: pkg.name,
		description: pkg.description || "Subscription package",
		icon: Sparkles,
		monthlyPrice,
		yearlyPrice,
		currency,
		features,
		cta: "Get started",
		ctaVariant: "brand-primary",
	};
};

function CheckoutContent() {
	const searchParams = useSearchParams();
	const [currentStep, setCurrentStep] = useState(1);
	const [formData, setFormData] = useState<CheckoutFormData>(initialFormData);
	const [selectedPlan, setSelectedPlan] = useState<PricingPlan | null>(null);
	const [isEnterpriseFlow, setIsEnterpriseFlow] = useState(false);
	const [externalPlan, setExternalPlan] = useState<PricingPlan | null>(null);

	const packageIdParam = searchParams.get("packageId");
	const billingCycleParam = searchParams.get("billingCycle");
	const checkoutIdParam = searchParams.get("checkoutId");

	const availablePlans = useMemo(() => {
		if (!externalPlan) return basePlans;
		if (basePlans.some((plan) => plan.id === externalPlan.id)) {
			return basePlans.map((plan) =>
				plan.id === externalPlan.id ? externalPlan : plan
			);
		}
		return [...basePlans, externalPlan];
	}, [externalPlan]);

	// Initialize from URL params
	useEffect(() => {
		if (packageIdParam || checkoutIdParam) return;

		const planId = searchParams.get("plan");
		const billing = searchParams.get("billing");

		if (planId) {
			const plan = availablePlans.find((p) => p.id === planId);
			if (plan) {
				setSelectedPlan(plan);
				setFormData((prev) => ({
					...prev,
					planId: plan.id,
					billingFrequency: billing === "monthly" ? "monthly" : "yearly",
					subscriptionLength:
						billing === "monthly" ? "1-month" : "1-year",
				}));

				// Auto-trigger enterprise flow if enterprise plan is selected via URL
				if (plan.id === "enterprise") {
					setIsEnterpriseFlow(true);
				}
			}
		} else {
			// Default to Plus plan
			const plusPlan = availablePlans.find((p) => p.id === "plus");
			if (plusPlan) {
				setSelectedPlan(plusPlan);
			}
		}
	}, [searchParams, packageIdParam, checkoutIdParam, availablePlans]);

	useEffect(() => {
		if (!packageIdParam && !checkoutIdParam) return;

		let cancelled = false;

		const loadPackage = async () => {
			if (!paymentApiBase) return;
			try {
				const response = await fetch(
					packageIdParam
						? `${paymentApiBase}/subscriptionPackage/${packageIdParam}/NovVal`
						: `${paymentApiBase}/subscriptionPackage/activePackages/NoVal`
				);
				if (!response.ok) return;
				const payload = (await response.json()) as ApiResponse;
				const packages = Array.isArray(payload.data)
					? payload.data
					: payload.data
						? [payload.data]
						: [];

				const matchByPackageId = packageIdParam
					? packages.find((pkg) => pkg.packageId === packageIdParam)
					: undefined;
				const matchByCheckoutId = checkoutIdParam
					? packages.find((pkg) =>
							pkg.subscriptionPlans?.some(
								(plan) =>
									plan.priceId === checkoutIdParam ||
									plan.planid === checkoutIdParam
							)
						)
					: undefined;
				const selectedPackage = matchByPackageId ?? matchByCheckoutId;
				if (!selectedPackage || cancelled) return;

				const normalizedCycle = billingCycleParam?.toUpperCase();
				const planByCycle = normalizedCycle
					? selectedPackage.subscriptionPlans?.find(
							(plan) =>
								plan.billingCycle?.toUpperCase() === normalizedCycle
						)
					: undefined;
				const planByCheckoutId = checkoutIdParam
					? selectedPackage.subscriptionPlans?.find(
							(plan) =>
								plan.priceId === checkoutIdParam ||
								plan.planid === checkoutIdParam
						)
					: undefined;
				const selectedSubscriptionPlan =
					planByCycle ?? planByCheckoutId ?? selectedPackage.subscriptionPlans?.[0];

				const mappedPlan = mapPackageToPricingPlan(selectedPackage);

				if (cancelled) return;

				setExternalPlan(mappedPlan);
				setSelectedPlan(mappedPlan);
				setFormData((prev) => ({
					...prev,
					planId: mappedPlan.id,
					packageId: selectedPackage.packageId,
					billingCycle: selectedSubscriptionPlan?.billingCycle?.toUpperCase() as
						| "YEARLY"
						| "MONTHLY"
						| undefined,
					checkoutId:
						checkoutIdParam ??
						selectedSubscriptionPlan?.priceId ??
						selectedSubscriptionPlan?.planid,
					subscriptionPlanId: selectedSubscriptionPlan?.planid,
					minQuantity: selectedPackage.minquantity ?? prev.minQuantity,
					maxQuantity: selectedPackage.maxquantity ?? prev.maxQuantity,
					numberOfUsers: Math.min(
						selectedPackage.maxquantity ?? prev.maxQuantity ?? prev.numberOfUsers,
						Math.max(
							selectedPackage.minquantity ?? prev.minQuantity ?? prev.numberOfUsers,
							prev.numberOfUsers
						)
					),
					billingFrequency:
						selectedSubscriptionPlan?.billingCycle?.toUpperCase() === "MONTHLY"
							? "monthly"
							: "yearly",
					subscriptionLength:
						selectedSubscriptionPlan?.billingCycle?.toUpperCase() === "MONTHLY"
							? "1-month"
							: "1-year",
				}));
			} catch (error) {
				// Ignore API errors and fall back to static plans.
			}
		};

		loadPackage();

		return () => {
			cancelled = true;
		};
	}, [packageIdParam, billingCycleParam, checkoutIdParam]);

	// Update selected plan when planId changes
	useEffect(() => {
		const plan = availablePlans.find((p) => p.id === formData.planId);
		if (plan) {
			setSelectedPlan(plan);
		}
	}, [formData.planId, availablePlans]);

	const updateFormData = (updates: Partial<CheckoutFormData>) => {
		setFormData((prev) => ({ ...prev, ...updates }));
	};

	const nextStep = () => {
		if (currentStep < steps.length) {
			setCurrentStep((prev) => prev + 1);
		}
	};

	const prevStep = () => {
		if (currentStep > 1) {
			setCurrentStep((prev) => prev - 1);
		}
	};

	const goToStep = (step: number) => {
		if (step <= currentStep) {
			setCurrentStep(step);
		}
	};

	// Handle enterprise plan selection
	const handleEnterpriseSelect = () => {
		setIsEnterpriseFlow(true);
	};

	const renderStep = () => {
		// If enterprise flow is active, show contact sales step
		if (isEnterpriseFlow) {
			return (
				<ContactSalesStep
					formData={formData}
					updateFormData={updateFormData}
					selectedPlan={selectedPlan}
				/>
			);
		}

		const stepProps = {
			formData,
			updateFormData,
			nextStep,
			prevStep,
			allPlans: availablePlans,
		};

		switch (currentStep) {
			case 1:
				return (
					<SubscriptionStep
						{...stepProps}
						onEnterpriseSelect={handleEnterpriseSelect}
					/>
				);
			case 2:
				return <EmailStep {...stepProps} />;
			case 3:
				return <PersonalDetailsStep {...stepProps} />;
			case 4:
				return <SignInStep {...stepProps} />;
			case 5:
				return <PaymentStep {...stepProps} />;
			case 6:
				return (
					<ConfirmationStep formData={formData} selectedPlan={selectedPlan} />
				);
			default:
				return (
					<SubscriptionStep
						{...stepProps}
						onEnterpriseSelect={handleEnterpriseSelect}
					/>
				);
		}
	};

	return (
		<CheckoutLayout
			currentStep={currentStep}
			steps={steps}
			selectedPlan={selectedPlan}
			formData={formData}
			onStepClick={goToStep}
			isEnterprise={isEnterpriseFlow}
			disabledSteps={formData.isMelper ? [3, 4] : undefined}
		>
			<AnimatePresence mode="wait">
				<motion.div
					key={isEnterpriseFlow ? "enterprise" : currentStep}
					initial={{ opacity: 0, x: 20 }}
					animate={{ opacity: 1, x: 0 }}
					exit={{ opacity: 0, x: -20 }}
					transition={{ duration: 0.3 }}
				>
					{renderStep()}
				</motion.div>
			</AnimatePresence>
		</CheckoutLayout>
	);
}

function CheckoutLoading() {
	return (
		<div className="min-h-screen bg-background flex items-center justify-center">
			<div className="flex flex-col items-center gap-4">
				<div className="w-10 h-10 border-4 border-primary/30 border-t-primary rounded-full animate-spin" />
				<p className="text-muted-foreground animate-pulse">
					Loading checkout...
				</p>
			</div>
		</div>
	);
}

export default function CheckoutPage() {
	return (
		<Suspense fallback={<CheckoutLoading />}>
			<CheckoutContent />
		</Suspense>
	);
}
