import type {
	ApplicationCommandOptionData,
	ApplicationCommandPermissions,
	ApplicationCommandType,
	AutocompleteInteraction,
	CacheType,
	ChatInputCommandInteraction,
	Client,
	ClientEvents,
	Collection,
	CommandInteractionOptionResolver,
	InteractionContextType,
	MessageComponentInteraction,
	MessageContextMenuCommandInteraction,
	ModalSubmitFields,
	ModalSubmitInteraction,
	UserContextMenuCommandInteraction,
} from "discord.js";
import type { Kysely } from "kysely";
import type { BotConfigType } from "../schemas/config.schema";
import type { Database } from "./db.types";

declare module "discord.js" {
	export interface Client {
		config: BotConfigType;
		db: Kysely<Database>;
		commands: Collection<string, BotCommand>;
		events: Collection<string, BotEvent>;
		contexts: Collection<string, BotContext>;
		components: Collection<string, BotComponent>;
		modals: Collection<string, BotModal>;
		intervals: Collection<string, BotInterval>;
	}
}

export interface BotCommand {
	enabled: boolean;
	name: string;
	description: string;
	nsfw?: boolean;
	permissions?: ApplicationCommandPermissions[];
	contexts?: InteractionContextType[];
	options?: ApplicationCommandOptionData[];
	autocomplete: (interaction: AutocompleteInteraction) => void;
	run: (
		client: Client,
		interaction: ChatInputCommandInteraction,
		options: Omit<
			CommandInteractionOptionResolver<CacheType>,
			"getMessage" | "getFocused"
		>,
	) => void;
}

export interface BotEvent {
	enabled: boolean;
	name: string;
	type: keyof ClientEvents;
	once: boolean;
	// biome-ignore lint:/suspicious/noExplicitAny
	run: (...args: any) => void;
}

export interface BotContext {
	enabled: boolean;
	name: string;
	type: ApplicationCommandType;
	run: (
		client: Client,
		interaction:
			| UserContextMenuCommandInteraction
			| MessageContextMenuCommandInteraction,
	) => void;
}

export interface BotComponent {
	enabled: boolean;
	customId: string;
	run: (
		client: Client,
		interaction: MessageComponentInteraction,
		options: string[],
	) => void;
}

export interface BotModal {
	enabled: boolean;
	customId: string;
	run: (
		client: Client,
		interaction: ModalSubmitInteraction,
		fields: ModalSubmitFields,
	) => void;
}

export interface BotInterval {
	enabled: boolean;
	name: string;
	interval: number;
	immediate?: boolean;
	once?: boolean;
	run: (client: Client) => void;
}

export enum LoggerLevel {
	INFO = "info",
	WARN = "warn",
	ERROR = "error",
	HANDLER = "handler",
	DEBUG = "debug",
}
