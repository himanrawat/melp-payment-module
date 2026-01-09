"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { CheckoutFormData } from "@/app/payment/page";
import { PricingPlan } from "@/data/pricing";
import { motion } from "motion/react";
import { decryptText, encryptEmail } from "@/lib/melpCrypto";

interface PersonalDetailsStepProps {
	formData: CheckoutFormData;
	updateFormData: (updates: Partial<CheckoutFormData>) => void;
	nextStep: () => void;
	prevStep: () => void;
	allPlans: PricingPlan[];
}

const locationBaseUrl = process.env.NEXT_PUBLIC_MELP_SESSION_BASE_URL ?? "";
const profileBaseUrl = process.env.NEXT_PUBLIC_MELP_PROFILE_BASE_URL ?? "";
const locationEndpoint =
	process.env.NEXT_PUBLIC_MELP_LOCATION_ENDPOINT ??
	"/MelpService/getlocationbycity";
const professionEndpoint =
	process.env.NEXT_PUBLIC_MELP_PROFESSION_ENDPOINT ??
	"/MelpService/searchuserprofessions";
const departmentEndpoint =
	process.env.NEXT_PUBLIC_MELP_DEPARTMENT_ENDPOINT ??
	"/MelpService/searchuserdepartment";
const freelanceTitleEndpoint =
	process.env.NEXT_PUBLIC_MELP_FREELANCE_TITLE_ENDPOINT ??
	"/MelpService/getfreelancetitle";
const expertiseEndpoint =
	process.env.NEXT_PUBLIC_MELP_EXPERTISE_ENDPOINT ??
	"/MelpService/searchExpertise";

export default function PersonalDetailsStep({
	formData,
	updateFormData,
	nextStep,
	prevStep,
}: PersonalDetailsStepProps) {
	const isNonMelper = !formData.isMelper;
	const isIndividual =
		(formData.userType || "").toLowerCase() === "individual";
	const [errors, setErrors] = useState<Record<string, string>>({});
	const [locationQuery, setLocationQuery] = useState(() => {
		const parts = [formData.townCity, formData.state, formData.country].filter(
			Boolean
		);
		return parts.join(", ");
	});
	const [locationError, setLocationError] = useState("");
	const [isLocationLoading, setIsLocationLoading] = useState(false);
	const [locationOptions, setLocationOptions] = useState<
		{
			location: string;
			stateid?: string;
			cityid?: string;
			countryid?: string;
			phonecode?: string;
		}[]
	>([]);
	const [isLocationOpen, setIsLocationOpen] = useState(false);
	const [selectedLocation, setSelectedLocation] = useState<{
		location: string;
		stateid?: string;
		cityid?: string;
		countryid?: string;
		phonecode?: string;
	} | null>(null);
	const locationDebounceRef = useRef<number | null>(null);
	const locationRequestRef = useRef<AbortController | null>(null);
	const [professionOptions, setProfessionOptions] = useState<string[]>([]);
	const [isProfessionOpen, setIsProfessionOpen] = useState(false);
	const [isProfessionLoading, setIsProfessionLoading] = useState(false);
	const professionDebounceRef = useRef<number | null>(null);
	const professionRequestRef = useRef<AbortController | null>(null);
	const professionContainerRef = useRef<HTMLDivElement | null>(null);
	const skipNextProfessionFetchRef = useRef(false);
	const [departmentOptions, setDepartmentOptions] = useState<
		{ departmentname: string; departmentid?: string }[]
	>([]);
	const [isDepartmentOpen, setIsDepartmentOpen] = useState(false);
	const [isDepartmentLoading, setIsDepartmentLoading] = useState(false);
	const departmentDebounceRef = useRef<number | null>(null);
	const departmentRequestRef = useRef<AbortController | null>(null);
	const departmentContainerRef = useRef<HTMLDivElement | null>(null);
	const skipNextDepartmentFetchRef = useRef(false);
	const [workingAsOptions, setWorkingAsOptions] = useState<string[]>([]);
	const [isWorkingAsOpen, setIsWorkingAsOpen] = useState(false);
	const [isWorkingAsLoading, setIsWorkingAsLoading] = useState(false);
	const workingAsDebounceRef = useRef<number | null>(null);
	const workingAsRequestRef = useRef<AbortController | null>(null);
	const workingAsContainerRef = useRef<HTMLDivElement | null>(null);
	const skipNextWorkingAsFetchRef = useRef(false);
	const [expertiseOptions, setExpertiseOptions] = useState<string[]>([]);
	const [isExpertiseOpen, setIsExpertiseOpen] = useState(false);
	const [isExpertiseLoading, setIsExpertiseLoading] = useState(false);
	const expertiseDebounceRef = useRef<number | null>(null);
	const expertiseRequestRef = useRef<AbortController | null>(null);
	const expertiseContainerRef = useRef<HTMLDivElement | null>(null);
	const skipNextExpertiseFetchRef = useRef(false);

	const getSessionId = () => {
		if (typeof window === "undefined") return "";
		return localStorage.getItem("tempsessionId") ?? "";
	};

	const parseLocation = (value: string) => {
		const parts = value
			.split(",")
			.map((part) => part.trim())
			.filter(Boolean);
		return {
			city: parts[0] ?? "",
			state: parts[1] ?? "",
			country: parts[2] ?? "",
		};
	};

	const normalizeEncryptedPayload = (payload: unknown) => {
		if (
			payload &&
			typeof payload === "object" &&
			"data" in payload &&
			typeof (payload as { data?: unknown }).data === "string"
		) {
			try {
				const decrypted = decryptText((payload as { data: string }).data);
				console.log("Decrypted API data:", decrypted);
				return JSON.parse(decrypted);
			} catch {
				return payload;
			}
		}
		return payload;
	};

	const fetchLocationOptions = async (query: string) => {
		const trimmed = query.trim();
		if (trimmed.length < 2) {
			setLocationOptions([]);
			setIsLocationOpen(false);
			return;
		}
		if (
			formData.townCity.trim() &&
			formData.state.trim() &&
			formData.country.trim()
		) {
			setLocationOptions([]);
			setIsLocationOpen(false);
			return;
		}
		if (!locationBaseUrl) {
			setLocationError("Location service unavailable");
			setLocationOptions([]);
			setIsLocationOpen(false);
			return;
		}

		setIsLocationLoading(true);
		setLocationError("");

		locationRequestRef.current?.abort();
		const controller = new AbortController();
		locationRequestRef.current = controller;

		try {
			const sessionId = getSessionId();
			const response = await fetch(`${locationBaseUrl}${locationEndpoint}`, {
				method: "POST",
				headers: {
					Accept: "application/json",
					"Content-Type": "application/x-www-form-urlencoded",
				},
				body: new URLSearchParams({
					cityname: encryptEmail(trimmed),
					sessionid: sessionId,
				}),
				signal: controller.signal,
			});

			if (!response.ok) {
				throw new Error("Failed to fetch location");
			}

			const data = await response.json();
			console.log("Location API response:", data);
			const normalized = normalizeEncryptedPayload(data);
			const list = Array.isArray(normalized)
				? normalized
				: Array.isArray((normalized as { data?: unknown })?.data)
					? (normalized as { data: unknown[] }).data
					: (normalized as { data?: unknown })?.data
						? [(normalized as { data: unknown }).data]
						: normalized
							? [normalized]
							: [];

			const options = list
				.map(
					(item: {
						location?: string;
						stateid?: string;
						cityid?: string;
						countryid?: string;
						phonecode?: string;
					}) =>
						item?.location
							? {
									location: item.location,
									stateid: item.stateid,
									cityid: item.cityid,
									countryid: item.countryid,
									phonecode: item.phonecode,
								}
							: null
				)
				.filter(Boolean) as {
				location: string;
				stateid?: string;
				cityid?: string;
				countryid?: string;
				phonecode?: string;
			}[];

			setLocationOptions(options);
			setIsLocationOpen(options.length > 0);
		} catch (error) {
			if ((error as Error).name !== "AbortError") {
				setLocationError("Location lookup failed");
				setLocationOptions([]);
				setIsLocationOpen(false);
			}
		} finally {
			setIsLocationLoading(false);
		}
	};

	useEffect(() => {
		if (!locationQuery.trim()) {
			setLocationOptions([]);
			setIsLocationOpen(false);
			return;
		}
		if (
			formData.townCity.trim() &&
			formData.state.trim() &&
			formData.country.trim()
		) {
			setLocationOptions([]);
			setIsLocationOpen(false);
			return;
		}

		if (locationDebounceRef.current) {
			window.clearTimeout(locationDebounceRef.current);
		}

		locationDebounceRef.current = window.setTimeout(() => {
			void fetchLocationOptions(locationQuery);
		}, 400);

		return () => {
			if (locationDebounceRef.current) {
				window.clearTimeout(locationDebounceRef.current);
			}
		};
	}, [locationQuery, formData.townCity, formData.state, formData.country]);

	const fetchProfessionOptions = async (keyword: string) => {
		const trimmed = keyword.trim();
		if (trimmed.length < 2) {
			setProfessionOptions([]);
			setIsProfessionOpen(false);
			return;
		}
		if (!profileBaseUrl) {
			setProfessionOptions([]);
			setIsProfessionOpen(false);
			return;
		}
		if (!formData.email.trim()) {
			setProfessionOptions([]);
			setIsProfessionOpen(false);
			return;
		}

		const sessionId = getSessionId();
		if (!sessionId) {
			setProfessionOptions([]);
			setIsProfessionOpen(false);
			return;
		}

		setIsProfessionLoading(true);
		professionRequestRef.current?.abort();
		const controller = new AbortController();
		professionRequestRef.current = controller;

		try {
			const body = new URLSearchParams({
				sessionid: sessionId,
				keyword: trimmed,
				email: encryptEmail(formData.email),
			});
			const response = await fetch(`${profileBaseUrl}${professionEndpoint}`, {
				method: "POST",
				headers: {
					Accept: "application/json",
					"Content-Type": "application/x-www-form-urlencoded",
				},
				body,
				signal: controller.signal,
			});

			if (!response.ok) {
				throw new Error("Failed to fetch professions");
			}

			const data = await response.json();
			console.log("Profession API response:", data);
			const normalized = normalizeEncryptedPayload(data);
			const list = Array.isArray(normalized)
				? normalized
				: Array.isArray((normalized as { data?: unknown })?.data)
					? (normalized as { data: unknown[] }).data
					: (normalized as { data?: unknown })?.data
						? [(normalized as { data: unknown }).data]
						: Array.isArray((normalized as { list?: unknown })?.list)
							? (normalized as { list: unknown[] }).list
							: [];

			const options = list
				.map(
					(item: {
						name?: string;
						profession?: string;
						title?: string;
						professionname?: string;
					}) =>
						typeof item === "string"
							? item
							: item?.professionname ?? item?.profession ?? item?.title ?? item?.name
				)
				.filter(Boolean) as string[];

			setProfessionOptions(options);
			setIsProfessionOpen(options.length > 0);
		} catch (error) {
			if ((error as Error).name !== "AbortError") {
				setProfessionOptions([]);
				setIsProfessionOpen(false);
			}
		} finally {
			setIsProfessionLoading(false);
		}
	};

	useEffect(() => {
		if (isIndividual) return;
		if (!formData.jobTitle.trim()) {
			setProfessionOptions([]);
			setIsProfessionOpen(false);
			return;
		}
		if (skipNextProfessionFetchRef.current) {
			skipNextProfessionFetchRef.current = false;
			return;
		}

		if (professionDebounceRef.current) {
			window.clearTimeout(professionDebounceRef.current);
		}

		professionDebounceRef.current = window.setTimeout(() => {
			void fetchProfessionOptions(formData.jobTitle);
		}, 350);

		return () => {
			if (professionDebounceRef.current) {
				window.clearTimeout(professionDebounceRef.current);
			}
		};
	}, [formData.jobTitle, formData.email, isIndividual]);

	const fetchDepartmentOptions = async (keyword: string) => {
		const trimmed = keyword.trim();
		if (trimmed.length < 2) {
			setDepartmentOptions([]);
			setIsDepartmentOpen(false);
			return;
		}
		if (!profileBaseUrl) {
			setDepartmentOptions([]);
			setIsDepartmentOpen(false);
			return;
		}
		if (!formData.email.trim()) {
			setDepartmentOptions([]);
			setIsDepartmentOpen(false);
			return;
		}

		const sessionId = getSessionId();
		if (!sessionId) {
			setDepartmentOptions([]);
			setIsDepartmentOpen(false);
			return;
		}

		setIsDepartmentLoading(true);
		departmentRequestRef.current?.abort();
		const controller = new AbortController();
		departmentRequestRef.current = controller;

		try {
			const body = new URLSearchParams({
				sessionid: sessionId,
				keyword: trimmed,
				email: encryptEmail(formData.email),
			});
			const response = await fetch(`${profileBaseUrl}${departmentEndpoint}`, {
				method: "POST",
				headers: {
					Accept: "application/json",
					"Content-Type": "application/x-www-form-urlencoded",
				},
				body,
				signal: controller.signal,
			});

			if (!response.ok) {
				throw new Error("Failed to fetch departments");
			}

			const data = await response.json();
			console.log("Department API response:", data);
			const normalized = normalizeEncryptedPayload(data);
			const list = Array.isArray(normalized)
				? normalized
				: Array.isArray((normalized as { data?: unknown })?.data)
					? (normalized as { data: unknown[] }).data
					: (normalized as { data?: unknown })?.data
						? [(normalized as { data: unknown }).data]
						: Array.isArray((normalized as { list?: unknown })?.list)
							? (normalized as { list: unknown[] }).list
							: [];

			const options = list
				.map((item: { departmentname?: string; departmentid?: string }) =>
					item?.departmentname
						? {
								departmentname: item.departmentname,
								departmentid: item.departmentid,
							}
						: null
				)
				.filter(Boolean) as { departmentname: string; departmentid?: string }[];

			setDepartmentOptions(options);
			setIsDepartmentOpen(options.length > 0);
		} catch (error) {
			if ((error as Error).name !== "AbortError") {
				setDepartmentOptions([]);
				setIsDepartmentOpen(false);
			}
		} finally {
			setIsDepartmentLoading(false);
		}
	};

	useEffect(() => {
		if (isIndividual) return;
		if (!formData.departmentName?.trim()) {
			setDepartmentOptions([]);
			setIsDepartmentOpen(false);
			return;
		}
		if (skipNextDepartmentFetchRef.current) {
			skipNextDepartmentFetchRef.current = false;
			return;
		}

		if (departmentDebounceRef.current) {
			window.clearTimeout(departmentDebounceRef.current);
		}

		departmentDebounceRef.current = window.setTimeout(() => {
			void fetchDepartmentOptions(formData.departmentName ?? "");
		}, 350);

		return () => {
			if (departmentDebounceRef.current) {
				window.clearTimeout(departmentDebounceRef.current);
			}
		};
	}, [formData.departmentName, formData.email, isIndividual]);

	const fetchWorkingAsOptions = async (keyword: string) => {
		const trimmed = keyword.trim();
		if (trimmed.length < 2) {
			setWorkingAsOptions([]);
			setIsWorkingAsOpen(false);
			return;
		}
		if (!profileBaseUrl || !formData.email.trim()) {
			setWorkingAsOptions([]);
			setIsWorkingAsOpen(false);
			return;
		}
		const sessionId = getSessionId();
		if (!sessionId) {
			setWorkingAsOptions([]);
			setIsWorkingAsOpen(false);
			return;
		}

		setIsWorkingAsLoading(true);
		workingAsRequestRef.current?.abort();
		const controller = new AbortController();
		workingAsRequestRef.current = controller;

		try {
			const body = new URLSearchParams({
				sessionid: sessionId,
				keyword: trimmed,
				email: encryptEmail(formData.email),
			});
			const response = await fetch(
				`${profileBaseUrl}${freelanceTitleEndpoint}`,
				{
				method: "POST",
				headers: {
					Accept: "application/json",
					"Content-Type": "application/x-www-form-urlencoded",
				},
				body,
				signal: controller.signal,
				}
			);
			if (!response.ok) {
				throw new Error("Failed to fetch working as titles");
			}
			const data = await response.json();
			console.log("Working as API response:", data);
			const normalized = normalizeEncryptedPayload(data);
			const list = Array.isArray((normalized as { titledata?: unknown })?.titledata)
				? (normalized as { titledata: { title?: string }[] }).titledata
				: [];
			const options = list
				.map((item) => item?.title)
				.filter(Boolean) as string[];
			setWorkingAsOptions(options);
			setIsWorkingAsOpen(options.length > 0);
		} catch (error) {
			if ((error as Error).name !== "AbortError") {
				setWorkingAsOptions([]);
				setIsWorkingAsOpen(false);
			}
		} finally {
			setIsWorkingAsLoading(false);
		}
	};

	useEffect(() => {
		if (!isIndividual) return;
		if (!formData.jobTitle.trim()) {
			setWorkingAsOptions([]);
			setIsWorkingAsOpen(false);
			return;
		}
		if (skipNextWorkingAsFetchRef.current) {
			skipNextWorkingAsFetchRef.current = false;
			return;
		}

		if (workingAsDebounceRef.current) {
			window.clearTimeout(workingAsDebounceRef.current);
		}

		workingAsDebounceRef.current = window.setTimeout(() => {
			void fetchWorkingAsOptions(formData.jobTitle);
		}, 350);

		return () => {
			if (workingAsDebounceRef.current) {
				window.clearTimeout(workingAsDebounceRef.current);
			}
		};
	}, [formData.jobTitle, formData.email, isIndividual]);

	const fetchExpertiseOptions = async (keyword: string) => {
		const trimmed = keyword.trim();
		if (trimmed.length < 2) {
			setExpertiseOptions([]);
			setIsExpertiseOpen(false);
			return;
		}
		if (!profileBaseUrl || !formData.email.trim()) {
			setExpertiseOptions([]);
			setIsExpertiseOpen(false);
			return;
		}
		const sessionId = getSessionId();
		if (!sessionId) {
			setExpertiseOptions([]);
			setIsExpertiseOpen(false);
			return;
		}

		setIsExpertiseLoading(true);
		expertiseRequestRef.current?.abort();
		const controller = new AbortController();
		expertiseRequestRef.current = controller;

		try {
			const body = new URLSearchParams({
				sessionid: sessionId,
				keyword: trimmed,
				email: encryptEmail(formData.email),
				pageno: "1",
			});
			const response = await fetch(`${profileBaseUrl}${expertiseEndpoint}`, {
				method: "POST",
				headers: {
					Accept: "application/json",
					"Content-Type": "application/x-www-form-urlencoded",
				},
				body,
				signal: controller.signal,
			});
			if (!response.ok) {
				throw new Error("Failed to fetch expertise");
			}
			const data = await response.json();
			console.log("Expertise API response:", data);
			const normalized = normalizeEncryptedPayload(data);
			const list = Array.isArray((normalized as { skilldata?: unknown })?.skilldata)
				? (normalized as { skilldata: { skill?: string }[] }).skilldata
				: [];
			const options = list
				.map((item) => item?.skill)
				.filter(Boolean) as string[];
			setExpertiseOptions(options);
			setIsExpertiseOpen(options.length > 0);
		} catch (error) {
			if ((error as Error).name !== "AbortError") {
				setExpertiseOptions([]);
				setIsExpertiseOpen(false);
			}
		} finally {
			setIsExpertiseLoading(false);
		}
	};

	useEffect(() => {
		if (!isIndividual) return;
		if (!formData.departmentName?.trim()) {
			setExpertiseOptions([]);
			setIsExpertiseOpen(false);
			return;
		}
		if (skipNextExpertiseFetchRef.current) {
			skipNextExpertiseFetchRef.current = false;
			return;
		}

		if (expertiseDebounceRef.current) {
			window.clearTimeout(expertiseDebounceRef.current);
		}

		expertiseDebounceRef.current = window.setTimeout(() => {
			void fetchExpertiseOptions(formData.departmentName ?? "");
		}, 350);

		return () => {
			if (expertiseDebounceRef.current) {
				window.clearTimeout(expertiseDebounceRef.current);
			}
		};
	}, [formData.departmentName, formData.email, isIndividual]);

	useEffect(() => {
		const handleOutsideClick = (event: MouseEvent) => {
			if (!professionContainerRef.current) return;
			if (!professionContainerRef.current.contains(event.target as Node)) {
				setIsProfessionOpen(false);
			}
			if (!departmentContainerRef.current) return;
			if (!departmentContainerRef.current.contains(event.target as Node)) {
				setIsDepartmentOpen(false);
			}
			if (!workingAsContainerRef.current) return;
			if (!workingAsContainerRef.current.contains(event.target as Node)) {
				setIsWorkingAsOpen(false);
			}
			if (!expertiseContainerRef.current) return;
			if (!expertiseContainerRef.current.contains(event.target as Node)) {
				setIsExpertiseOpen(false);
			}
		};

		document.addEventListener("mousedown", handleOutsideClick);
		return () => {
			document.removeEventListener("mousedown", handleOutsideClick);
		};
	}, []);

	const validateForm = () => {
		const newErrors: Record<string, string> = {};

		if (!formData.firstName.trim()) newErrors.firstName = "Required";
		if (!formData.surname.trim()) newErrors.surname = "Required";
		if (!formData.jobTitle.trim()) newErrors.jobTitle = "Required";
		if (!locationQuery.trim()) {
			newErrors.location = "Required";
		} else if (!selectedLocation) {
			newErrors.location = "Select a valid location from the dropdown";
		}

		setErrors(newErrors);
		return Object.keys(newErrors).length === 0;
	};

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		if (selectedLocation && selectedLocation.location !== locationQuery.trim()) {
			setSelectedLocation(null);
		}
		if (validateForm()) {
			nextStep();
		}
	};

	const handleBack = () => {
		setLocationQuery("");
		setLocationOptions([]);
		setIsLocationOpen(false);
		setLocationError("");
		setProfessionOptions([]);
		setIsProfessionOpen(false);
		updateFormData({
			townCity: "",
			state: "",
			country: "",
			cityId: "",
			jobTitle: "",
			departmentName: "",
			departmentId: "",
		});
		prevStep();
	};

	return (
		<form onSubmit={handleSubmit}>
			<motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
				<h2 className="text-xl font-semibold text-foreground mb-1">
					Your details
				</h2>
				<p className="text-sm text-muted-foreground mb-5">
					Tell us about yourself.
				</p>
			</motion.div>

			{/* Personal Info Section */}
			<motion.div
				initial={{ opacity: 0, y: 8 }}
				animate={{ opacity: 1, y: 0 }}
				transition={{ delay: 0.05 }}
				className="space-y-3 mb-5"
			>
				<p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
					Personal
				</p>

				<div className="grid grid-cols-2 gap-3">
					<div>
						<Label className="text-xs mb-1">
							First name <span className="text-destructive">*</span>
						</Label>
						<Input
							type="text"
							value={formData.firstName}
							onChange={(e) => updateFormData({ firstName: e.target.value })}
							className={errors.firstName ? "border-destructive" : ""}
						/>
						{errors.firstName && (
							<p className="mt-0.5 text-[10px] text-destructive">
								{errors.firstName}
							</p>
						)}
					</div>
					<div>
						<Label className="text-xs mb-1">
							Surname <span className="text-destructive">*</span>
						</Label>
						<Input
							type="text"
							value={formData.surname}
							onChange={(e) => updateFormData({ surname: e.target.value })}
							className={errors.surname ? "border-destructive" : ""}
						/>
						{errors.surname && (
							<p className="mt-0.5 text-[10px] text-destructive">
								{errors.surname}
							</p>
						)}
					</div>
				</div>

				<div>
					<Label className="text-xs mb-1">
						{isIndividual ? "Working as" : "Job title"}{" "}
						<span className="text-destructive">*</span>
					</Label>
					{isIndividual ? (
						<div className="relative" ref={workingAsContainerRef}>
							<Input
								type="text"
								value={formData.jobTitle}
								onChange={(e) => updateFormData({ jobTitle: e.target.value })}
								onFocus={() =>
									setIsWorkingAsOpen(workingAsOptions.length > 0)
								}
								className={errors.jobTitle ? "border-destructive" : ""}
								placeholder="e.g. Consultant"
								autoComplete="off"
							/>
							{isWorkingAsLoading && (
								<p className="mt-0.5 text-[10px] text-muted-foreground">
									Loading titles...
								</p>
							)}
							{isWorkingAsOpen && workingAsOptions.length > 0 && (
								<div className="absolute left-0 right-0 top-full z-20 mt-1 max-h-40 overflow-y-auto rounded-lg border bg-background shadow-lg">
									{workingAsOptions.map((option) => (
										<button
											key={option}
											type="button"
											onClick={() => {
												updateFormData({ jobTitle: option });
												skipNextWorkingAsFetchRef.current = true;
												setIsWorkingAsOpen(false);
											}}
											className="block w-full px-3 py-2 text-left text-xs text-foreground hover:bg-muted transition-colors"
										>
											{option}
										</button>
									))}
								</div>
							)}
						</div>
					) : (
						<div className="relative" ref={professionContainerRef}>
							<Input
								type="text"
								value={formData.jobTitle}
								onChange={(e) =>
									updateFormData({ jobTitle: e.target.value })
								}
								onFocus={() =>
									setIsProfessionOpen(professionOptions.length > 0)
								}
								className={errors.jobTitle ? "border-destructive" : ""}
								placeholder="e.g. Product Manager"
								autoComplete="off"
							/>
							{isProfessionLoading && (
								<p className="mt-0.5 text-[10px] text-muted-foreground">
									Loading professions...
								</p>
							)}
							{isProfessionOpen && professionOptions.length > 0 && (
								<div className="absolute left-0 right-0 top-full z-20 mt-1 max-h-40 overflow-y-auto rounded-lg border bg-background shadow-lg">
									{professionOptions.map((option) => (
										<button
											key={option}
											type="button"
											onClick={() => {
												updateFormData({ jobTitle: option });
												skipNextProfessionFetchRef.current = true;
												setIsProfessionOpen(false);
											}}
											className="block w-full px-3 py-2 text-left text-xs text-foreground hover:bg-muted transition-colors"
										>
											{option}
										</button>
									))}
								</div>
							)}
						</div>
					)}
					{errors.jobTitle && (
						<p className="mt-0.5 text-[10px] text-destructive">
							{errors.jobTitle}
						</p>
					)}
				</div>

				<div>
					<Label className="text-xs mb-1">
						{isIndividual ? "Service offered" : "Department"}
					</Label>
					{isIndividual ? (
						<div className="relative" ref={expertiseContainerRef}>
							<Input
								type="text"
								value={formData.departmentName ?? ""}
								onChange={(e) =>
									updateFormData({
										departmentName: e.target.value,
										departmentId: "",
									})
								}
								onFocus={() =>
									setIsExpertiseOpen(expertiseOptions.length > 0)
								}
								placeholder="e.g. Consulting"
								autoComplete="off"
							/>
							{isExpertiseLoading && (
								<p className="mt-0.5 text-[10px] text-muted-foreground">
									Loading expertise...
								</p>
							)}
							{isExpertiseOpen && expertiseOptions.length > 0 && (
								<div className="absolute left-0 right-0 top-full z-20 mt-1 max-h-40 overflow-y-auto rounded-lg border bg-background shadow-lg">
									{expertiseOptions.map((option) => (
										<button
											key={option}
											type="button"
											onClick={() => {
												updateFormData({
													departmentName: option,
													departmentId: "",
												});
												skipNextExpertiseFetchRef.current = true;
												setIsExpertiseOpen(false);
											}}
											className="block w-full px-3 py-2 text-left text-xs text-foreground hover:bg-muted transition-colors"
										>
											{option}
										</button>
									))}
								</div>
							)}
						</div>
					) : (
						<div className="relative" ref={departmentContainerRef}>
							<Input
								type="text"
								value={formData.departmentName ?? ""}
								onChange={(e) =>
									updateFormData({
										departmentName: e.target.value,
										departmentId: "",
									})
								}
								onFocus={() =>
									setIsDepartmentOpen(departmentOptions.length > 0)
								}
								placeholder="e.g. Engineering"
								autoComplete="off"
							/>
							{isDepartmentLoading && (
								<p className="mt-0.5 text-[10px] text-muted-foreground">
									Loading departments...
								</p>
							)}
							{isDepartmentOpen && departmentOptions.length > 0 && (
								<div className="absolute left-0 right-0 top-full z-20 mt-1 max-h-40 overflow-y-auto rounded-lg border bg-background shadow-lg">
									{departmentOptions.map((option) => (
										<button
											key={`${option.departmentname}-${option.departmentid ?? ""}`}
											type="button"
											onClick={() => {
												updateFormData({
													departmentName: option.departmentname,
													departmentId: option.departmentid ?? "",
												});
												skipNextDepartmentFetchRef.current = true;
												setIsDepartmentOpen(false);
											}}
											className="block w-full px-3 py-2 text-left text-xs text-foreground hover:bg-muted transition-colors"
										>
											{option.departmentname}
										</button>
									))}
								</div>
							)}
						</div>
					)}
				</div>

				<div>
					<Label className="text-xs mb-1">
						{isIndividual ? "Expertise level" : "Company name"}
					</Label>
					{isIndividual ? (
						<select
							value={formData.companyName}
							onChange={(e) => updateFormData({ companyName: e.target.value })}
							className="w-full rounded-lg border bg-background px-3 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
						>
							<option value="">Select level</option>
							<option value="Beginner">Beginner</option>
							<option value="Intermediate">Intermediate</option>
							<option value="Expert">Expert</option>
						</select>
					) : (
						<Input
							type="text"
							value={formData.companyName}
							onChange={(e) => updateFormData({ companyName: e.target.value })}
							placeholder="Company name"
						/>
					)}
				</div>
			</motion.div>

			{/* Address Section */}
			<motion.div
				initial={{ opacity: 0, y: 8 }}
				animate={{ opacity: 1, y: 0 }}
				transition={{ delay: 0.1 }}
				className="space-y-3 mb-5"
			>
				<p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
					Address
				</p>

				<div className="relative">
					<Label className="text-xs mb-1">
						Location <span className="text-destructive">*</span>
					</Label>
					<Input
						type="text"
						value={locationQuery}
						onChange={(e) => {
							setLocationQuery(e.target.value);
							setLocationError("");
							setSelectedLocation(null);
							updateFormData({ townCity: "", state: "", country: "", cityId: "" });
						}}
						onFocus={() => setIsLocationOpen(locationOptions.length > 0)}
						className={errors.location || locationError ? "border-destructive" : ""}
						placeholder="City, State, Country"
						autoComplete="off"
					/>
					{isLocationLoading && (
						<p className="mt-0.5 text-[10px] text-muted-foreground">
							Looking up location...
						</p>
					)}
					{(errors.location || locationError) && !isLocationLoading && (
						<p className="mt-0.5 text-[10px] text-destructive">
							{errors.location || locationError}
						</p>
					)}
					{isLocationOpen && locationOptions.length > 0 && (
						<div className="absolute left-0 right-0 top-full z-20 mt-1 max-h-40 overflow-y-auto rounded-lg border bg-background shadow-lg">
							{locationOptions.map((option) => (
								<button
									key={`${option.location}-${option.cityid ?? ""}`}
									type="button"
									onClick={() => {
										setLocationQuery(option.location);
										setSelectedLocation(option);
										const parsed = parseLocation(option.location);
										updateFormData({
											townCity: parsed.city,
											state: parsed.state,
											country: parsed.country || formData.country,
											cityId: option.cityid ?? formData.cityId,
										});
										setIsLocationOpen(false);
									}}
									className="block w-full px-3 py-2 text-left text-xs text-foreground hover:bg-muted transition-colors"
								>
									{option.location}
								</button>
							))}
						</div>
					)}
				</div>

			</motion.div>

			{/* Terms */}
			<motion.p
				initial={{ opacity: 0, y: 8 }}
				animate={{ opacity: 1, y: 0 }}
				transition={{ delay: 0.2 }}
				className="text-[10px] text-muted-foreground mb-5"
			>
				By continuing, you agree to our{" "}
				<a href="#" className="text-primary hover:underline">
					Terms
				</a>{" "}
				and{" "}
				<a href="#" className="text-primary hover:underline">
					Privacy Policy
				</a>
				.
			</motion.p>

			{/* Action Buttons */}
			<motion.div
				initial={{ opacity: 0, y: 8 }}
				animate={{ opacity: 1, y: 0 }}
				transition={{ delay: 0.25 }}
				className="flex gap-2"
			>
				<Button variant="brand-primary" type="submit" className="h-10">
					Continue
				</Button>
				<Button
					type="button"
					variant="outline"
					onClick={handleBack}
					className="h-10"
				>
					Back
				</Button>
			</motion.div>
		</form>
	);
}
