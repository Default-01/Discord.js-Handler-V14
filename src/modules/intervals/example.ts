import type { BotInterval } from "../../types/handler.types.js";

export default {
	enabled: false,
	name: "example",
	interval: 10000,

	run: async (_client) => {
		console.log("Example Interval");
	},
} satisfies BotInterval;
