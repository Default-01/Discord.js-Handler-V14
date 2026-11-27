/** biome-ignore-all lint:/suspicious/noExplicitAny: <explanation> */

import chalk from "chalk";
import fs from "fs";
import path from "path";

let packageJson = { version: "1.0.0", name: "dbd-bot" };
try {
	// In production (build), look for package.json in the actual project root
	const pkgPath = path.join(__dirname, "..", "..", "..", "package.json");
	packageJson = JSON.parse(
		fs.readFileSync(pkgPath, "utf-8"),
	) as typeof packageJson;
} catch {
	// Use defaults
}

export type LogLevel =
	| "ERROR"
	| "INFO"
	| "SUCCESS"
	| "WARNING"
	| "DEBUG"
	| "AUTH";

interface LogEntry {
	id: string;
	message: string;
	module?: string;
	level: LogLevel;
	timestamp: Date;
}

interface ReplaceData {
	[key: string | number | symbol]: unknown;
}

// Add string prototype to replace welcomer variables
declare global {
	interface String {
		replacer(replaceData: ReplaceData): string;
	}
}

/**
 * Replacer function to replace all instances of a string in a string
 */
String.prototype.replacer = function (replaceData) {
	const keysWithBraces = Object.keys(replaceData).map((key) => `{${key}}`);
	const regex = new RegExp(keysWithBraces.join("|"), "g");
	return this.replace(regex, (match: string) => {
		const keyWithoutBraces = match.slice(1, -1);
		const value = replaceData[keyWithoutBraces];
		if (value === undefined) return match;
		if (
			typeof value === "string" ||
			typeof value === "number" ||
			typeof value === "boolean"
		) {
			return String(value);
		}
		return JSON.stringify(value);
	});
};

// Logger state management
class LoggerState {
	private logs: Map<string, LogEntry> = new Map();
	private spinnerIntervals: Map<string, NodeJS.Timeout> = new Map();
	private activeSpinners: Set<string> = new Set();

	addLog(
		message: string,
		level: LogLevel,
		isSpinner: boolean = false,
		module?: string,
	): string {
		const id = `${Date.now()}-${Math.random()}`;
		const log: LogEntry = {
			id,
			message,
			module,
			level,
			timestamp: new Date(),
		};

		this.logs.set(id, log);

		this.outputLog(log);

		return id;
	}

	updateLog(id: string, message: string, level?: LogLevel) {
		const log = this.logs.get(id);
		if (log) {
			log.message = message;
			if (level) log.level = level;
			log.timestamp = new Date();

			this.outputLog(log);
		}
	}

	removeLog(id: string) {
		this.logs.delete(id);
	}

	private outputLog(log: LogEntry) {
		const config = logConfig[log.level];
		const time = log.timestamp.toLocaleTimeString();

		const formattedMessage =
			chalk.gray("│ ") +
			chalk.dim(`${time} `) +
			config.color.bold(`${config.symbol} `) +
			config.color(`${config.label} `) +
			chalk.gray("› ") +
			(log.module ? chalk.white.bold(log.module) + chalk.gray(" › ") : "") +
			log.message;

		// If there are active spinners, clear the current line first
		if (this.activeSpinners.size > 0) {
			process.stdout.write("\r\x1b[K");
		}

		console.log(formattedMessage);
	}

	cleanup() {
		this.logs.clear();
	}
}

export const loggerState = new LoggerState();

// Log level configuration
const logConfig = {
	ERROR: { color: chalk.red, symbol: "×", label: "error" },
	INFO: { color: chalk.blue, symbol: "i", label: "info" },
	SUCCESS: { color: chalk.green, symbol: "✓", label: "success" },
	WARNING: { color: chalk.yellow, symbol: "!", label: "warning" },
	DEBUG: { color: chalk.gray, symbol: "·", label: "debug" },
	AUTH: { color: chalk.magenta, symbol: "⁎", label: "auth" },
};

// Initialize the logger UI
export async function initLogger() {
	// Display startup logo immediately
	displayStartupLogo();
	// Small delay to ensure it's rendered
	await new Promise((resolve) => setTimeout(resolve, 50));
}

function displayStartupLogo() {
	const nodeVersion = process.version;
	const platform = process.platform;

	console.log("");
	console.log(chalk.dim.bold("\n Welcome to"));
	console.log(chalk.bold("  ___  ___ ___    _  _ _____  ___   _ ___ "));
	console.log(chalk.bold(" |   \\| _ )   \\  | \\| | __\\ \\/ / | | / __/"));
	console.log(chalk.bold(" | |) | _ \\ |) | | .\\ | _| >  <| |_| \\__ \\"));
	console.log(chalk.bold(" |___/|___/___/  |_|\\_|___/_/\\_\\\\___/|___/"));
	console.log("");

	console.log(chalk.gray.bold("● ") + chalk.bold("SYSTEM INFO"));
	console.log(
		chalk.gray("│ ") +
			chalk.dim(" Version: ") +
			chalk.greenBright("v" + packageJson.version),
	);
	console.log(
		chalk.gray("│ ") + chalk.dim(" Node: ") + chalk.yellowBright(nodeVersion),
	);
	console.log(
		chalk.gray("│ ") + chalk.dim(" Platform: ") + chalk.magentaBright(platform),
	);
	console.log(
		chalk.gray("╰─") + chalk.dim(" Author: ") + chalk.cyanBright("default01"),
	);
	console.log("");

	console.log(chalk.gray.bold("● ") + chalk.bold("INITIALIZATION"));
	console.log(chalk.gray("╰─ ") + chalk.dim("Starting up bot services..."));
	console.log("");

	console.log(chalk.gray.bold("○ ") + chalk.bold("LOGS"));
	console.log(
		chalk.gray("│ ") + chalk.dim("Real-time activity will appear below"),
	);
	console.log(chalk.gray("│"));
}

// Main Logger function
export interface LoggerParams {
	message: string;
	level: LogLevel;
	module?: string;
}

/**
 * Logger function to log messages to the console
 *
 * @example
 * // Simple text logging
 * Logger({ message: 'This is an error message', level: 'ERROR' });
 *
 * // Info logging
 * Logger({ message: 'Processing item...', level: 'INFO' });
 *
 * // Spinner logging
 * const logId = Logger({
 *   message: createSpinnerLog('Loading...'),
 *   level: 'INFO'
 * });
 *
 * // Later, update the log
 * updateLog(logId, 'Loading complete!', 'SUCCESS');
 *
 * @returns The unique ID of the log entry
 */
export function Logger({ message, level, module }: LoggerParams): string {
	// Skip DEBUG logs if DEBUG environment variable is not set to 'true'
	if (level === "DEBUG" && process.env.DEBUG !== "true") {
		return ""; // Return empty string as log ID since it wasn't logged
	}

	// Check if it's a spinner message
	const isSpinner = typeof message === "string" && message.includes("SPINNER:");
	const cleanMessage = isSpinner ? message.replace("SPINNER:", "") : message;

	return loggerState.addLog(cleanMessage, level, isSpinner, module);
}

/**
 * Wait for logs to process
 * Useful when you need to ensure logs are visible before continuing
 */
export async function flushLogs(): Promise<void> {
	await new Promise((resolve) => setTimeout(resolve, 50));
}

/**
 * Update an existing log entry
 * Useful for updating spinner logs or progress indicators
 *
 * @param id - The log ID returned from Logger()
 * @param message - The new message
 * @param level - Optional new log level
 */
export function updateLog(id: string, message: string, level?: LogLevel): void {
	loggerState.updateLog(id, message, level);
}

/**
 * Remove a log entry
 * Useful for removing temporary spinner logs
 *
 * @param id - The log ID returned from Logger()
 */
export function removeLog(id: string): void {
	loggerState.removeLog(id);
}

/**
 * Print a hyperlink in the terminal (if supported)
 */
export function printHyperlink(url: string, text: string): string {
	const osc8Start = `\x1B]8;;${url}\x07`;
	const osc8End = `\x1B]8;;\x07`;
	return osc8Start + text + osc8End;
}

/**
 * Text formatting utilities for log messages
 * These functions return formatted strings with ANSI escape codes
 */

/**
 * Make text dimmed/faded
 * @example
 * Logger({ message: `Server: ${dim('localhost:3000')}`, level: 'INFO' })
 */
export function dim(text: string): string {
	return chalk.dim(text);
}

/**
 * Make text bold
 * @example
 * Logger({ message: `Status: ${bold('Connected')}`, level: 'INFO' })
 */
export function bold(text: string): string {
	return chalk.bold(text);
}

/**
 * Make text italic
 * @example
 * Logger({ message: `Note: ${italic('Please wait...')}`, level: 'INFO' })
 */
export function italic(text: string): string {
	return chalk.italic(text);
}

/**
 * Make text underlined
 * @example
 * Logger({ message: `Important: ${underline('Read this')}`, level: 'INFO' })
 */
export function underline(text: string): string {
	return chalk.underline(text);
}

/**
 * Color text with a specific color
 * @example
 * Logger({ message: `Status: ${color('active', 'green')}`, level: 'INFO' })
 */
export function color(text: string, colorName: string): string {
	return (chalk as any)[colorName]?.(text) ?? text;
}

/**
 * Combine multiple text styles
 * @example
 * Logger({ message: `Server: ${styled('localhost', { color: 'cyan', bold: true })}`, level: 'INFO' })
 */
export function styled(
	text: string,
	styles: {
		color?: string;
		bold?: boolean;
		italic?: boolean;
		underline?: boolean;
		dimColor?: boolean;
	},
): string {
	let result = text;

	if (styles.color) {
		result = (chalk as any)[styles.color]?.(result) ?? result;
	}
	if (styles.bold) {
		result = chalk.bold(result);
	}
	if (styles.italic) {
		result = chalk.italic(result);
	}
	if (styles.underline) {
		result = chalk.underline(result);
	}
	if (styles.dimColor) {
		result = chalk.dim(result);
	}

	return result;
}

/**
 * Create a formatted log message by combining plain text and styled elements
 * @example
 * Logger({
 *   message: formatMessage('Modules: ', dim('module1, module2, module3')),
 *   level: 'INFO'
 * })
 */
export function formatMessage(...parts: string[]): string {
	return parts.join("");
}

/**
 * Show the startup log screen
 * This is automatically shown when initLogger() is called
 * Logs will replace it once logging begins
 */
export async function startupLog() {
	await initLogger();
}

// Export for cleanup
export function cleanupLogger() {
	loggerState.cleanup();
}
