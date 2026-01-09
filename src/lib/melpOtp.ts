"use client";

import { ensureDeviceId } from "@/lib/melpSession";
import { decryptText, encryptEmail } from "@/lib/melpCrypto";

const MELP_BASE_URL = process.env.NEXT_PUBLIC_MELP_BASE_URL ?? "";
const MELP_OTP_BASE_URL =
	process.env.NEXT_PUBLIC_MELP_OTP_BASE_URL ?? MELP_BASE_URL;
const REQUEST_OTP_ENDPOINT =
	process.env.NEXT_PUBLIC_MELP_OTP_REQUEST_ENDPOINT ??
	"/MelpService/melplogin/requestotp";
const VERIFY_OTP_ENDPOINT =
	process.env.NEXT_PUBLIC_MELP_OTP_VERIFY_ENDPOINT ??
	"/MelpService/melplogin/loginwithemailotp";

type OtpResponse = {
	status?: string;
	message?: string;
	token?: string;
	userId?: string;
	email?: string;
	data?: string;
	expiresIn?: number;
};

const parseJsonResponse = async (response: Response) => {
	const contentType = response.headers.get("content-type") ?? "";
	if (!contentType.includes("application/json")) {
		const text = await response.text();
		throw new Error(
			`Unexpected response (${response.status}): ${text.slice(0, 120)}`
		);
	}
	return (await response.json()) as OtpResponse;
};

export const requestOtp = async (email: string, sessionId: string) => {
	if (!MELP_OTP_BASE_URL) {
		throw new Error("Missing NEXT_PUBLIC_MELP_OTP_BASE_URL");
	}
	const body = new URLSearchParams({
		email: encryptEmail(email),
		sessionid: sessionId,
	});

	const response = await fetch(
		`${MELP_OTP_BASE_URL}${REQUEST_OTP_ENDPOINT}`,
		{
			method: "POST",
			headers: {
				Accept: "application/json",
				"Content-Type": "application/x-www-form-urlencoded",
			},
			body,
		}
	);

	if (!response.ok) {
		const text = await response.text();
		throw new Error(
			`OTP request failed (${response.status}): ${text.slice(0, 120)}`
		);
	}

	return await parseJsonResponse(response);
};

export const verifyOtp = async ({
	email,
	otp,
	sessionId,
}: {
	email: string;
	otp: string;
	sessionId: string;
}) => {
	const deviceId = ensureDeviceId();
	if (!MELP_OTP_BASE_URL) {
		throw new Error("Missing NEXT_PUBLIC_MELP_OTP_BASE_URL");
	}

	const body = new URLSearchParams({
		email: encryptEmail(email),
		otp: encryptEmail(otp),
		devicetype: "2",
		sessionid: sessionId,
		deviceid: deviceId,
	});

	const response = await fetch(
		`${MELP_OTP_BASE_URL}${VERIFY_OTP_ENDPOINT}`,
		{
			method: "POST",
			headers: {
				Accept: "application/json",
				"Content-Type": "application/x-www-form-urlencoded",
			},
			body,
		}
	);

	if (!response.ok) {
		const text = await response.text();
		throw new Error(
			`OTP verification failed (${response.status}): ${text.slice(0, 120)}`
		);
	}

	const payload = await parseJsonResponse(response);
	let decryptedEmail: string | undefined;
	let decryptedMessage: string | undefined;
	let decryptedData: string | undefined;
	let decryptedDataJson: unknown;
	try {
		if (payload.email) {
			decryptedEmail = decryptText(payload.email);
		}
		if (payload.message) {
			decryptedMessage = decryptText(payload.message);
		}
		if (payload.data) {
			decryptedData = decryptText(payload.data);
			try {
				decryptedDataJson = JSON.parse(decryptedData);
			} catch {
				decryptedDataJson = undefined;
			}
		}
	} catch {
		// Ignore decryption failures; payload may be plain text.
	}
	console.log("loginwithemailotp response:", payload, {
		decryptedEmail,
		decryptedMessage,
		decryptedData,
		decryptedDataJson,
	});
	return payload;
};
