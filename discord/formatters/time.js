function formatRelative(timestamp) {
	if (!timestamp) return 'Unknown';
	const ms = typeof timestamp === 'number' ? timestamp : Date.parse(timestamp);
	if (!Number.isFinite(ms)) return 'Unknown';
	const deltaSeconds = Math.round((Date.now() - ms) / 1000);
	if (deltaSeconds < 5) return 'just now';
	if (deltaSeconds < 60) return `${deltaSeconds}s ago`;
	const deltaMinutes = Math.round(deltaSeconds / 60);
	if (deltaMinutes < 60) return `${deltaMinutes}m ago`;
	const deltaHours = Math.round(deltaMinutes / 60);
	if (deltaHours < 24) return `${deltaHours}h ago`;
	const deltaDays = Math.round(deltaHours / 24);
	return `${deltaDays}d ago`;
}

function formatDuration(seconds) {
	if (seconds === null || seconds === undefined) return 'N/A';
	if (seconds < 60) return `${Math.max(seconds, 0)}s`;
	const minutes = Math.floor(seconds / 60);
	const remainingSeconds = seconds % 60;
	if (minutes < 60) {
		const secPart = remainingSeconds ? ` ${remainingSeconds}s` : '';
		return `${minutes}m${secPart}`;
	}
	const hours = Math.floor(minutes / 60);
	const remainingMinutes = minutes % 60;
	return `${hours}h ${remainingMinutes}m`;
}

function formatTimestamp(timestamp) {
	if (!timestamp) return 'Unknown';
	const date = typeof timestamp === 'number' ? new Date(timestamp) : new Date(timestamp);
	if (Number.isNaN(date.getTime())) return 'Unknown';
	return date.toLocaleString();
}

module.exports = {
	formatRelative,
	formatDuration,
	formatTimestamp,
};
