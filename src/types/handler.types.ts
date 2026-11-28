import type {
	ApplicationCommandOptionData,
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
	PermissionResolvable,
	UserContextMenuCommandInteraction,
} from "discord.js";
import type { Kysely } from "kysely";
import type { BotConfigType } from "../schemas/config.schema.js";
import type { Database } from "./db.types.js";

declare module "discord.js" {
	export interface Client {
		cache: Collection<string, unknown>;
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
	permissions?: PermissionResolvable[];
	cooldown?: number;
	contexts?: InteractionContextType[];
	options?: ApplicationCommandOptionData[];
	autocomplete?: (interaction: AutocompleteInteraction) => void | Promise<void>;
	run: (
		client: Client,
		interaction: ChatInputCommandInteraction,
		options: Omit<
			CommandInteractionOptionResolver<CacheType>,
			"getMessage" | "getFocused"
		>,
	) => void | Promise<void>;
}

export interface BotEvent {
	enabled: boolean;
	name: string;
	type: keyof ClientEvents;
	once: boolean;
	// biome-ignore lint:/suspicious/noExplicitAny: Discord event argument types vary by event
	run: (...args: any[]) => void | Promise<void>;
}

export interface BotContext {
	enabled: boolean;
	name: string;
	type: ApplicationCommandType;
	permissions?: PermissionResolvable[];
	cooldown?: number;
	run: (
		client: Client,
		interaction:
			| UserContextMenuCommandInteraction
			| MessageContextMenuCommandInteraction,
	) => void | Promise<void>;
}

export interface BotComponent {
	enabled: boolean;
	customId: string;
	permissions?: PermissionResolvable[];
	cooldown?: number;
	run: (
		client: Client,
		interaction: MessageComponentInteraction,
		options: string[],
	) => void | Promise<void>;
}

export interface BotModal {
	enabled: boolean;
	customId: string;
	run: (
		client: Client,
		interaction: ModalSubmitInteraction,
		fields: ModalSubmitFields,
	) => void | Promise<void>;
}

export interface BotInterval {
	enabled: boolean;
	name: string;
	interval: number;
	immediate?: boolean;
	once?: boolean;
	running?: boolean;
	run: (client: Client) => void | Promise<void>;
}
