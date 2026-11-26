import { z } from 'zod';

export const DerivErrorSchema = z.object({
  msg_type: z.string().optional(),
  req_id: z.number().optional(),
  error: z.object({
    code: z.string(),
    message: z.string(),
  }),
});

export const V1ActiveSymbolItemSchema = z.object({
  underlying_symbol: z.string(),
  underlying_symbol_name: z.string(),
  underlying_symbol_type: z.string().optional(),
  market: z.string(),
  submarket: z.string().optional().default(''),
  subgroup: z.string().optional().default(''),
  pip_size: z.number().optional(),
  is_trading_suspended: z.union([z.number(), z.boolean()]).optional().default(0),
  exchange_is_open: z.union([z.number(), z.boolean()]).optional().default(1),
});

export const V1ActiveSymbolsResponseSchema = z.object({
  msg_type: z.literal('active_symbols'),
  req_id: z.number().optional(),
  active_symbols: z.array(V1ActiveSymbolItemSchema),
});

export const V3ActiveSymbolItemSchema = z.object({
  symbol: z.string(),
  display_name: z.string(),
  symbol_type: z.string().optional(),
  market: z.string(),
  submarket: z.string().optional().default(''),
  subgroup: z.string().optional().default(''),
  pip: z.number().optional(),
  is_trading_suspended: z.union([z.number(), z.boolean()]).optional().default(0),
  exchange_is_open: z.union([z.number(), z.boolean()]).optional().default(1),
});

export const V3ActiveSymbolsResponseSchema = z.object({
  msg_type: z.literal('active_symbols'),
  req_id: z.number().optional(),
  active_symbols: z.array(V3ActiveSymbolItemSchema),
});

export const TickPayloadSchema = z.object({
  msg_type: z.literal('tick'),
  req_id: z.number().optional(),
  subscription: z
    .object({
      id: z.string(),
    })
    .optional(),
  tick: z.object({
    symbol: z.string(),
    quote: z.union([z.number(), z.string()]),
    epoch: z.number(),
    pip_size: z.number().int().nonnegative().optional(),
    id: z.string().optional(),
    ask: z.number().optional(),
    bid: z.number().optional(),
  }),
});

export const HistoryPayloadSchema = z.object({
  msg_type: z.literal('history'),
  req_id: z.number().optional(),
  pip_size: z.number().int().nonnegative().optional(),
  subscription: z
    .object({
      id: z.string(),
    })
    .optional(),
  echo_req: z
    .object({
      ticks_history: z.string().optional(),
    })
    .optional(),
  history: z.object({
    prices: z.array(z.union([z.number(), z.string()])),
    times: z.array(z.number()),
  }),
});

export const PingResponseSchema = z.object({
  msg_type: z.literal('ping'),
  req_id: z.number().optional(),
  ping: z.literal('pong'),
});

export const ForgetResponseSchema = z.object({
  msg_type: z.literal('forget'),
  req_id: z.number().optional(),
  forget: z.union([z.literal(1), z.literal(0), z.boolean()]),
  echo_req: z
    .object({
      forget: z.string().optional(),
    })
    .optional(),
});

export const ForgetAllResponseSchema = z.object({
  msg_type: z.literal('forget_all'),
  req_id: z.number().optional(),
  forget_all: z.array(z.string()),
});
