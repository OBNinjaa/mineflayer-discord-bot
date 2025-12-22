const fs = require('node:fs');
const path = require('node:path');

const DATA_DIR = path.join(__dirname, '..', '..', 'data');
const ACCOUNTS_PATH = path.join(DATA_DIR, 'accounts.json');
const AUTH_ROOT = path.join(DATA_DIR, 'auth');

function ensureDir(dirPath) {
	if (!fs.existsSync(dirPath)) {
		fs.mkdirSync(dirPath, { recursive: true });
	}
}

class AccountStore {
	constructor(filePath = ACCOUNTS_PATH) {
		this.filePath = filePath;
		this.accounts = [];
		ensureDir(path.dirname(this.filePath));
		ensureDir(AUTH_ROOT);
	}

	load() {
		if (!fs.existsSync(this.filePath)) {
			this.accounts = [];
			this.save();
			return;
		}

		const raw = fs.readFileSync(this.filePath, 'utf8');
		try {
			const parsed = JSON.parse(raw);
			if (!Array.isArray(parsed)) {
				throw new Error('accounts.json must contain an array.');
			}
			this.accounts = parsed.map((account) => this.normalizeStoredAccount(account));
		} catch (error) {
			throw new Error(`Unable to parse accounts.json: ${error.message}`);
		}
	}

	save() {
		const payload = JSON.stringify(this.accounts, null, 2);
		fs.writeFileSync(this.filePath, payload);
	}

	list() {
		return [...this.accounts];
	}

	getAccount(name) {
		if (!name) return null;
		const target = this.normalizeName(name);
		return this.accounts.find((account) => this.normalizeName(account.name) === target) || null;
	}

	addAccount({ name, type = 'microsoft', authDir } = {}) {
		if (!name || typeof name !== 'string') {
			throw new Error('Account name is required.');
		}

		const normalizedName = this.normalizeName(name);
		if (this.accounts.some((account) => this.normalizeName(account.name) === normalizedName)) {
			throw new Error(`Account "${name}" already exists.`);
		}

		if (type !== 'microsoft') {
			throw new Error('Only microsoft accounts are supported.');
		}

		const resolvedAuthDir = path.resolve(authDir || path.join(AUTH_ROOT, normalizedName));
		ensureDir(resolvedAuthDir);

		const account = {
			name: name.trim(),
			type: 'microsoft',
			authDir: resolvedAuthDir,
		};

		this.accounts.push(account);
		this.save();

		return account;
	}

	removeAccount(name) {
		const normalizedName = this.normalizeName(name);
		const index = this.accounts.findIndex((account) => this.normalizeName(account.name) === normalizedName);
		if (index === -1) {
			throw new Error(`Account "${name}" does not exist.`);
		}
		const [removed] = this.accounts.splice(index, 1);
		this.save();
		return removed;
	}

	normalizeStoredAccount(account) {
		if (!account || typeof account !== 'object') {
			throw new Error('Invalid account entry found in accounts.json.');
		}
		const { name, type, authDir } = account;
		if (!name || typeof name !== 'string') {
			throw new Error('Account entry missing "name".');
		}
		if (type !== 'microsoft') {
			throw new Error(`Unsupported account type "${type}" in accounts.json.`);
		}
		if (!authDir || typeof authDir !== 'string') {
			throw new Error(`Account "${name}" is missing authDir.`);
		}
		return {
			name: name.trim(),
			type: 'microsoft',
			authDir: path.resolve(authDir),
		};
	}

	normalizeName(name) {
		return String(name || '').trim().toLowerCase();
	}
}

module.exports = {
	AccountStore,
	AUTH_ROOT,
};
