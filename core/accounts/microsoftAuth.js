const fs = require('node:fs');
const path = require('node:path');
const { Authflow, Titles } = require('prismarine-auth');

function ensureAuthDir(authDir) {
	const resolved = path.resolve(authDir);
	if (!fs.existsSync(resolved)) {
		fs.mkdirSync(resolved, { recursive: true });
	}
	return resolved;
}

async function runDeviceCodeLogin(account, { runtimeMode = 'dry' } = {}) {
	if (!account) {
		throw new Error('Account is required for Microsoft login.');
	}

	if (runtimeMode !== 'live') {
		console.log(`[DRY_RUN][ACCOUNT] Would request Microsoft device login for account ${account.name}.`);
		return { status: 'dry-run' };
	}

	const authDir = ensureAuthDir(account.authDir);
	let deviceCodeSeen = false;

	const flow = new Authflow(
		account.name,
		authDir,
		{
			flow: 'live',
			authTitle: Titles.MinecraftJava,
			deviceType: 'Win32',
		},
		(code) => {
			deviceCodeSeen = true;
			console.log(`[ACCOUNT] Device code generated for account ${account.name}`);
			console.log(`[ACCOUNT] Visit ${code.verification_uri} and enter code ${code.user_code}`);
			console.log('[ACCOUNT] Waiting for device confirmation...');
		},
	);

	try {
		if (!deviceCodeSeen) {
			console.log(`[ACCOUNT] Checking cached authentication for account ${account.name}...`);
		}
		await flow.getMinecraftJavaToken({ fetchProfile: true });
		console.log(`[ACCOUNT] Login successful for account ${account.name}`);
		return { status: 'success' };
	} catch (error) {
		console.error(`[ACCOUNT] Login failed for account ${account.name}: ${error.message}`);
		throw error;
	}
}

module.exports = {
	runDeviceCodeLogin,
};
