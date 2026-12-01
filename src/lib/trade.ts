export type TradeState = "offered" | "accepted" | "rejected" | "timeout";

export type TradeRecord = {
  trade_id: string;
  asset_id: string;
  offer: string;
  state: TradeState;
  observed: 0 | 1;
  ping_id: string | null;
  source: "p2p-trade";
  level3: false;
  settlement_written: false;
  created_at: string;
  closed_at: string | null;
};
