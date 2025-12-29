const marketingBaseUrl = (
	process.env.NEXT_PUBLIC_MARKETING_BASE_URL || "http://localhost:3000"
).replace(/\/$/, "");

export function marketingUrl(path: string) {
	return `${marketingBaseUrl}${path.startsWith("/") ? path : `/${path}`}`;
}

export { marketingBaseUrl };
