export type CustomsChannelValue = "" | "xanh" | "vang" | "do";

export declare function normalizeCustomsChannel(value: unknown): CustomsChannelValue;

export type CustomsChannelBonusConfig = {
  enabled?: boolean;
  label?: string;
  xanh?: number;
  vang?: number;
  do?: number;
};

export declare function customsChannelBonusPoints(
  row: Record<string, unknown>,
  channelBonus: CustomsChannelBonusConfig | undefined,
): number;

export declare function customsChannelExplainLabel(channel: Exclude<CustomsChannelValue, "">): string;