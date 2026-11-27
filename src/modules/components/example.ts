import type { BotComponent } from "../../types/handler.types";

export default {
  enabled: true,
  customId: "example_component",

  run: async (_client, interaction, _options) => {
    interaction.reply({
      ephemeral: true,
      content: "Example Component",
    });
  },
} satisfies BotComponent;
