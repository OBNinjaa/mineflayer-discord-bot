function normalizeError(error) {
	if (!error) {
		return {
			code: 'UNKNOWN',
			message: 'Unknown error',
		};
	}

	if (typeof error === 'string') {
		return {
			code: deriveCode(error),
			message: error,
		};
	}

	const message = error.message || String(error);
	const code = deriveCode(message, error.code || error.name);

	return {
		code,
		message,
		details: extractDetails(error),
	};
}

function deriveCode(message, rawCode) {
	const normalized = (rawCode || '').toString().toUpperCase();
	if (normalized.includes('AUTH')) return 'AUTH_FAILED';
	if (normalized.includes('RATE')) return 'RATE_LIMIT';

	const text = (message || '').toLowerCase();
	if (text.includes('kicked')) return 'KICKED';
	if (text.includes('auth') || text.includes('credential')) return 'AUTH_FAILED';
	if (text.includes('timeout') || text.includes('network')) return 'NETWORK_ERROR';
	if (text.includes('enoent') || text.includes('econnrefused') || text.includes('host')) return 'SERVER_OFFLINE';

	return 'UNKNOWN';
}

function extractDetails(error) {
	const details = {};
	if (error.status) {
		details.status = error.status;
	}
	if (error.reason) {
		details.reason = error.reason;
	}
	if (error.data && typeof error.data === 'object') {
		details.data = error.data;
	}
	return Object.keys(details).length ? details : undefined;
}

module.exports = {
	normalizeError,
};
