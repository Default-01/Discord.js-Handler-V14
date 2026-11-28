import type { Interaction, PermissionResolvable } from "discord.js";
import { PermissionsBitField } from "discord.js";

const cooldowns = new Map<string, number>();

export function consumeCooldown(
	interaction: Interaction,
	action: string,
	durationMs: number,
): number {
	if (!Number.isFinite(durationMs) || durationMs <= 0) return 0;

	const now = Date.now();
	if (cooldowns.size > 1_000) {
		for (const [key, expiresAt] of cooldowns) {
			if (expiresAt <= now) cooldowns.delete(key);
		}
	}

	const key = `${action}:${interaction.user.id}`;
	const expiresAt = cooldowns.get(key) ?? 0;
	if (expiresAt > now) return expiresAt - now;
	cooldowns.set(key, now + durationMs);
	return 0;
}

export function clearCooldown(interaction: Interaction, action: string): void {
	cooldowns.delete(`${action}:${interaction.user.id}`);
}

export function missingPermissions(
	interaction: Interaction,
	permissions: PermissionResolvable[] = [],
): PermissionResolvable[] {
	return permissions.filter(
		(permission) => !interaction.memberPermissions?.has(permission),
	);
}

export function formatPermissions(permissions: PermissionResolvable[]): string {
	return permissions
		.flatMap((permission) => new PermissionsBitField(permission).toArray())
		.join(", ");
}

export async function acknowledgeIfNeeded(
	interaction: Interaction,
	ephemeral = true,
): Promise<void> {
	if (
		"deferReply" in interaction &&
		interaction.isRepliable() &&
		!interaction.replied &&
		!interaction.deferred
	) {
		await interaction.deferReply({ ephemeral });
	}
}
