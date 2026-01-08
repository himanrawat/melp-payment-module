"use client";

import { ensureDeviceId } from "@/lib/melpSession";
import { decryptText, encryptEmail } from "@/lib/melpCrypto";

const MELP_BASE_URL = process.env.NEXT_PUBLIC_MELP_BASE_URL ?? "";
const SIGNUP_ENDPOINT =
	process.env.NEXT_PUBLIC_MELP_SIGNUP_ENDPOINT ?? "/MelpService/melpsignup/v1";

type SignupResponse = {
	status?: string;
	message?: string;
	token?: string;
	userId?: string;
	email?: string;
	expiresIn?: number;
};

export const signupUser = async ({
	email,
	password,
	fullname,
	sessionId,
	jobTitle,
	companyName,
	cityId,
	departmentName,
	departmentId,
	userType,
}: {
	email: string;
	password: string;
	fullname: string;
	sessionId: string;
	jobTitle: string;
	companyName: string;
	cityId?: string;
	departmentName?: string;
	departmentId?: string;
	userType?: string;
}) => {
	if (!MELP_BASE_URL) {
		throw new Error("Missing NEXT_PUBLIC_MELP_BASE_URL");
	}

	const deviceId = ensureDeviceId();
	const isIndividual = (userType ?? "").toLowerCase() === "individual";
	const body = new URLSearchParams({
		email: encryptEmail(email),
		password: encryptEmail(password),
		devicetype: "2",
		sessionid: sessionId,
		fullname,
		title: jobTitle,
		department: departmentName ?? "",
		departmentid: departmentId ?? "",
		companyname: companyName,
		cityid: cityId ?? "",
		deviceid: deviceId,
		language: "en",
	});
	if (isIndividual) {
		body.set("workingas", jobTitle);
		body.set("expertise", companyName);
		body.set("skill", departmentName ?? "");
	}

	const response = await fetch(`${MELP_BASE_URL}${SIGNUP_ENDPOINT}`, {
		method: "POST",
		headers: {
			Accept: "application/json",
			"Content-Type": "application/x-www-form-urlencoded",
		},
		body,
	});

	if (!response.ok) {
		const text = await response.text();
		throw new Error(
			`Signup failed (${response.status}): ${text.slice(0, 120)}`
		);
	}

	const payload = (await response.json()) as SignupResponse & { data?: string };
	try {
		if (payload.data) {
			console.log("melpsignup decrypted data:", decryptText(payload.data));
		}
	} catch (error) {
		console.log("melpsignup decrypt failed:", error);
	}
	console.log("melpsignup response:", payload);
	return payload;
};
