"use client";

import { ec as EC } from "elliptic";
import BN from "bn.js";
import { sha256 } from "js-sha256";

const MELP_BASE_URL =
	process.env.NEXT_PUBLIC_MELP_SESSION_BASE_URL ??
	process.env.NEXT_PUBLIC_MELP_BASE_URL ??
	"";
const SESSION_ENDPOINT =
	process.env.NEXT_PUBLIC_MELP_SESSION_ENDPOINT ??
	"/MelpService/generatewebmelpsession";
const DEVICE_COOKIE = "melpdeviceid";

const ec = new EC("p256");

type SessionResponse = {
	status?: string;
	sessionid?: string;
	server_x?: string;
	server_y?: string;
	message?: string;
};

const parseJsonResponse = async (response: Response) => {
	const contentType = response.headers.get("content-type") ?? "";
	if (!contentType.includes("application/json")) {
		const text = await response.text();
		throw new Error(
			`Unexpected response (${response.status}): ${text.slice(0, 120)}`
		);
	}
	return (await response.json()) as SessionResponse;
};

const getCookie = (name: string) => {
	const nameEq = `${name}=`;
	const cookies = document.cookie.split(";");
	for (const cookie of cookies) {
		let trimmed = cookie.trim();
		if (trimmed.startsWith(nameEq)) {
			return trimmed.substring(nameEq.length);
		}
	}
	return null;
};

const setCookie = (name: string, value: string, days: number) => {
	let expires = "";
	if (days) {
		const date = new Date();
		date.setTime(date.getTime() + days * 24 * 60 * 60 * 1000);
		expires = `; expires=${date.toUTCString()}`;
	}
	document.cookie = `${name}=${value || ""}${expires}; path=/`;
};

export const ensureDeviceId = () => {
	let deviceId = getCookie(DEVICE_COOKIE);
	if (!deviceId) {
		const timestamp = Date.now();
		const random = Math.floor(100000 + Math.random() * 900000);
		deviceId = `${random}${timestamp}`.replace(/["']/g, "");
		setCookie(DEVICE_COOKIE, deviceId, 360);
	}
	return deviceId.replace(/["']/g, "");
};

export const getTempSessionId = () => {
	return localStorage.getItem("tempsessionId");
};

const generateClientKeyPair = () => {
	const keyPair = ec.genKeyPair();
	const publicKey = keyPair.getPublic();
	return {
		keyPair,
		clientX: publicKey.getX().toString(10),
		clientY: publicKey.getY().toString(10),
	};
};

const deriveTempHKey = (
	keyPair: EC.KeyPair,
	serverX: string,
	serverY: string
) => {
	const serverPoint = ec.curve.point(new BN(serverX, 10), new BN(serverY, 10));
	const sharedPoint = serverPoint.mul(keyPair.getPrivate());
	const encoded = sharedPoint.encode("hex", false);
	return sha256(encoded);
};

export const requestMelpSession = async (email: string) => {
	if (!MELP_BASE_URL) {
		throw new Error("Missing NEXT_PUBLIC_MELP_BASE_URL");
	}
	const deviceId = ensureDeviceId();
	const { keyPair, clientX, clientY } = generateClientKeyPair();
	const sessionId = getTempSessionId() ?? "";

	const body = new URLSearchParams({
		deviceid: deviceId,
		device: "2",
		client_x: clientX,
		client_y: clientY,
		email,
		sessionid: sessionId,
		devicetype: "2",
	});
	const response = await fetch(`${MELP_BASE_URL}${SESSION_ENDPOINT}`, {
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
			`Session request failed (${response.status}): ${text.slice(0, 120)}`
		);
	}

	const payload = await parseJsonResponse(response);
	if (payload.status !== "SUCCESS" || !payload.sessionid) {
		throw new Error(payload.message || "Session request rejected");
	}

	localStorage.setItem("tempsessionId", payload.sessionid);

	if (payload.server_x && payload.server_y) {
		localStorage.setItem("tempSX", payload.server_x);
		localStorage.setItem("tempSY", payload.server_y);
		const tempHKey = deriveTempHKey(keyPair, payload.server_x, payload.server_y);
		localStorage.setItem("tempHKey", tempHKey);
	}

	return { sessionId: payload.sessionid };
};
