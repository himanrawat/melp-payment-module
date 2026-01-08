"use client";

import aesjs from "aes-js";
import base64js from "base64-js";

const IV_BYTES = [
	48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 65, 66, 67, 68, 69, 70,
];

const getTempHKey = () => {
	return localStorage.getItem("tempHKey");
};

export const encryptEmail = (value: string) => {
	const keyHex = getTempHKey();
	if (!keyHex) {
		throw new Error("Missing tempHKey. Start a session first.");
	}

	const key = aesjs.utils.hex.toBytes(keyHex);
	let textBytes = aesjs.utils.utf8.toBytes(value);
	textBytes = aesjs.padding.pkcs7.pad(textBytes);
	const aesCbc = new aesjs.ModeOfOperation.cbc(key, IV_BYTES);
	const encryptedBytes = aesCbc.encrypt(textBytes);
	return base64js.fromByteArray(encryptedBytes);
};

export const decryptText = (base64Value: string) => {
	const keyHex = getTempHKey();
	if (!keyHex) {
		throw new Error("Missing tempHKey. Start a session first.");
	}

	const key = aesjs.utils.hex.toBytes(keyHex);
	const encryptedBytes = base64js.toByteArray(base64Value);
	const aesCbc = new aesjs.ModeOfOperation.cbc(key, IV_BYTES);
	let decryptedBytes = aesCbc.decrypt(encryptedBytes);
	decryptedBytes = aesjs.padding.pkcs7.strip(decryptedBytes);
	return aesjs.utils.utf8.fromBytes(decryptedBytes);
};
