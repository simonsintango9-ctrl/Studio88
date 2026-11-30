import { create } from 'zustand';
import { DERIV_ENDPOINTS } from '../config/markets';
import {
  connectDerivAccount,
  DerivApiClientError,
  fetchDerivAccounts,
  type DerivAccountCategory,
  type DerivAccountSummary,
} from '../services/deriv/accountsClient';

export type OtpSocketStatus = 'IDLE' | 'CONNECTING' | 'OPEN' | 'CLOSED' | 'ERROR';

export interface CategorySocketChannel {
  category: DerivAccountCategory;
  endpointBase: string;
  accountId: string | null;
  status: OtpSocketStatus;
  wsUrl: string | null;
  balance: number | null;
  currency: string | null;
  otpExpiresAt: number | null;
  otpUsed: boolean;
  message: string | null;
  error: string | null;
  lastBalanceUpdateAt: number | null;
}

const activeChannelSockets: Record<DerivAccountCategory, WebSocket | null> = {
  demo: null,
  real: null,
};

function createInitialChannel(category: DerivAccountCategory): CategorySocketChannel {
  return {
    category,
    endpointBase:
      category === 'demo' ? DERIV_ENDPOINTS.DEMO_WS_V1 : DERIV_ENDPOINTS.REAL_WS_V1,
    accountId: null,
    status: 'IDLE',
    wsUrl: null,
    balance: null,
    currency: null,
    otpExpiresAt: null,
    otpUsed: false,
    message: null,
    error: null,
    lastBalanceUpdateAt: null,
  };
}

function closeCategorySocket(category: DerivAccountCategory): void {
  const existing = activeChannelSockets[category];
  if (existing) {
    existing.onclose = null;
    existing.onerror = null;
    existing.close();
    activeChannelSockets[category] = null;
  }
}

interface AccountState {
  accounts: DerivAccountSummary[];
  selectedCategory: DerivAccountCategory;
  selectedAccountId: string;
  selectedByCategory: Record<DerivAccountCategory, string>;
  channels: Record<DerivAccountCategory, CategorySocketChannel>;

  isLoadingAccounts: boolean;
  hasLoadedAccounts: boolean;
  accountsError: string | null;
  credentialsMissing: boolean;
  credentialsRejected: boolean;

  isConnectingOtp: boolean;
  otpError: string | null;
  otpExpiresAt: number | null;
  otpUsed: boolean;
  socketStatus: OtpSocketStatus;
  socketMessage: string | null;

  connectedAccountId: string | null;
  liveBalance: number | null;
  liveCurrency: string | null;
  lastBalanceUpdateAt: number | null;

  loadAccounts: (options?: { autoConnect?: boolean }) => Promise<void>;
  selectCategory: (category: DerivAccountCategory) => void;
  selectAccountId: (accountId: string) => void;
  connectCategorySocket: (
    category: DerivAccountCategory,
    overrideAccountId?: string,
  ) => Promise<void>;
  connectSelectedAccount: (overrideAccountId?: string) => Promise<void>;
  connectBothAccountSockets: () => Promise<void>;
  disconnectCategorySocket: (category: DerivAccountCategory) => void;
  disconnectAccountSocket: () => void;
}

function syncActiveChannelMirror(
  state: Pick<AccountState, 'selectedCategory' | 'channels'>,
) {
  const active = state.channels[state.selectedCategory];
  return {
    isConnectingOtp: active.status === 'CONNECTING',
    otpError: active.error,
    otpExpiresAt: active.otpExpiresAt,
    otpUsed: active.otpUsed,
    socketStatus: active.status,
    socketMessage: active.message,
    connectedAccountId: active.accountId,
    liveBalance: active.balance,
    liveCurrency: active.currency,
    lastBalanceUpdateAt: active.lastBalanceUpdateAt,
  };
}

export const useAccountStore = create<AccountState>((set, get) => ({
  accounts: [],
  selectedCategory: 'demo',
  selectedAccountId: '',
  selectedByCategory: { demo: '', real: '' },
  channels: {
    demo: createInitialChannel('demo'),
    real: createInitialChannel('real'),
  },

  isLoadingAccounts: false,
  hasLoadedAccounts: false,
  accountsError: null,
  credentialsMissing: false,
  credentialsRejected: false,

  isConnectingOtp: false,
  otpError: null,
  otpExpiresAt: null,
  otpUsed: false,
  socketStatus: 'IDLE',
  socketMessage: null,

  connectedAccountId: null,
  liveBalance: null,
  liveCurrency: null,
  lastBalanceUpdateAt: null,

  loadAccounts: async (options = { autoConnect: true }) => {
    if (get().isLoadingAccounts) return;
    set({
      isLoadingAccounts: true,
      accountsError: null,
      credentialsMissing: false,
      credentialsRejected: false,
    });
    try {
      const { accounts } = await fetchDerivAccounts();
      const state = get();

      const demoList = accounts.filter((a) => a.category === 'demo');
      const realList = accounts.filter((a) => a.category === 'real');

      const nextDemoId = demoList.some(
        (a) => a.accountId === state.selectedByCategory.demo,
      )
        ? state.selectedByCategory.demo
        : demoList[0]?.accountId ?? '';

      const nextRealId = realList.some(
        (a) => a.accountId === state.selectedByCategory.real,
      )
        ? state.selectedByCategory.real
        : realList[0]?.accountId ?? '';

      let nextCategory = state.selectedCategory;
      if (nextCategory === 'demo' && !nextDemoId && nextRealId) {
        nextCategory = 'real';
      } else if (nextCategory === 'real' && !nextRealId && nextDemoId) {
        nextCategory = 'demo';
      }

      const nextSelectedId = nextCategory === 'demo' ? nextDemoId : nextRealId;

      const updatedChannels: Record<DerivAccountCategory, CategorySocketChannel> = {
        demo: {
          ...state.channels.demo,
          accountId: state.channels.demo.accountId ?? (nextDemoId || null),
        },
        real: {
          ...state.channels.real,
          accountId: state.channels.real.accountId ?? (nextRealId || null),
        },
      };

      set({
        accounts,
        selectedCategory: nextCategory,
        selectedAccountId: nextSelectedId,
        selectedByCategory: { demo: nextDemoId, real: nextRealId },
        channels: updatedChannels,
        hasLoadedAccounts: true,
        isLoadingAccounts: false,
        credentialsMissing: false,
        credentialsRejected: false,
        ...syncActiveChannelMirror({
          selectedCategory: nextCategory,
          channels: updatedChannels,
        }),
      });

      if (options.autoConnect !== false) {
        if (
          nextDemoId &&
          updatedChannels.demo.status !== 'OPEN' &&
          updatedChannels.demo.status !== 'CONNECTING'
        ) {
          void get().connectCategorySocket('demo', nextDemoId);
        }
        if (
          nextRealId &&
          updatedChannels.real.status !== 'OPEN' &&
          updatedChannels.real.status !== 'CONNECTING'
        ) {
          void get().connectCategorySocket('real', nextRealId);
        }
      }
    } catch (err) {
      const isMissingCreds =
        (err instanceof DerivApiClientError &&
          err.code === 'CREDENTIALS_NOT_CONFIGURED') ||
        (err instanceof Error && /not configured/i.test(err.message));
      const isRejectedCreds =
        err instanceof DerivApiClientError &&
        (err.code === 'DERIV_AUTH_REJECTED' || err.status === 401);

      set({
        accountsError:
          err instanceof Error ? err.message : 'Unable to fetch Deriv accounts',
        credentialsMissing: isMissingCreds,
        credentialsRejected: isRejectedCreds,
        isLoadingAccounts: false,
      });
    }
  },

  selectCategory: (category) => {
    const state = get();
    const matching = state.accounts.filter((a) => a.category === category);
    const savedForCat = state.selectedByCategory[category];
    const nextSelectedId = matching.some((a) => a.accountId === savedForCat)
      ? savedForCat
      : matching[0]?.accountId ?? '';

    const nextSelectedByCat = {
      ...state.selectedByCategory,
      [category]: nextSelectedId,
    };

    set({
      selectedCategory: category,
      selectedAccountId: nextSelectedId,
      selectedByCategory: nextSelectedByCat,
      ...syncActiveChannelMirror({
        selectedCategory: category,
        channels: state.channels,
      }),
    });

    const catChannel = state.channels[category];
    if (
      nextSelectedId &&
      (catChannel.accountId !== nextSelectedId ||
        (catChannel.status !== 'OPEN' && catChannel.status !== 'CONNECTING'))
    ) {
      void get().connectCategorySocket(category, nextSelectedId);
    }
  },

  selectAccountId: (accountId) => {
    const state = get();
    const match = state.accounts.find((a) => a.accountId === accountId);
    const category = match ? match.category : state.selectedCategory;
    const nextSelectedByCat = {
      ...state.selectedByCategory,
      [category]: accountId,
    };

    set({
      selectedAccountId: accountId,
      selectedCategory: category,
      selectedByCategory: nextSelectedByCat,
      ...syncActiveChannelMirror({
        selectedCategory: category,
        channels: state.channels,
      }),
    });

    const catChannel = state.channels[category];
    if (
      accountId &&
      (catChannel.accountId !== accountId ||
        (catChannel.status !== 'OPEN' && catChannel.status !== 'CONNECTING'))
    ) {
      void get().connectCategorySocket(category, accountId);
    }
  },

  connectCategorySocket: async (category, overrideAccountId) => {
    const state = get();
    const targetId =
      overrideAccountId ??
      state.selectedByCategory[category] ??
      state.accounts.find((a) => a.category === category)?.accountId ??
      '';
    if (!targetId) return;

    closeCategorySocket(category);

    const updateChannel = (patch: Partial<CategorySocketChannel>) => {
      set((prev) => {
        const nextChannels: Record<DerivAccountCategory, CategorySocketChannel> = {
          ...prev.channels,
          [category]: {
            ...prev.channels[category],
            ...patch,
          },
        };
        return {
          channels: nextChannels,
          ...syncActiveChannelMirror({
            selectedCategory: prev.selectedCategory,
            channels: nextChannels,
          }),
        };
      });
    };

    updateChannel({
      accountId: targetId,
      status: 'CONNECTING',
      error: null,
      message: `Requesting OTP for ${category.toUpperCase()} account ${targetId}…`,
    });

    try {
      const accountMeta = get().accounts.find((a) => a.accountId === targetId);
      const initialNumBalance =
        accountMeta?.balance !== null && accountMeta?.balance !== undefined
          ? Number(accountMeta.balance)
          : NaN;

      const { ws, otp } = await connectDerivAccount(targetId, {
        onOpen: () => {
          updateChannel({
            status: 'OPEN',
            accountId: targetId,
            currency:
              accountMeta && accountMeta.currency !== '—'
                ? accountMeta.currency
                : get().channels[category].currency,
            balance: Number.isFinite(initialNumBalance)
              ? initialNumBalance
              : get().channels[category].balance,
            message: `${category.toUpperCase()} WS connected (${targetId}) · Balance subscribed.`,
          });
        },
        onBalance: (update) => {
          updateChannel({
            balance: update.balance,
            currency: update.currency || get().channels[category].currency,
            accountId: update.loginid || targetId,
            lastBalanceUpdateAt: Date.now(),
          });
        },
        onApiError: (message) => {
          updateChannel({ error: message });
        },
        onError: () => {
          updateChannel({
            status: 'ERROR',
            message: `${category.toUpperCase()} WebSocket handshake failed or OTP expired.`,
          });
        },
        onClose: (code) => {
          if (activeChannelSockets[category] === ws) {
            activeChannelSockets[category] = null;
          }
          const prevStatus = get().channels[category].status;
          updateChannel({
            status: prevStatus === 'ERROR' ? 'ERROR' : 'CLOSED',
            message: `${category.toUpperCase()} WebSocket closed (code ${code}). Request fresh OTP to reconnect.`,
          });
        },
      });

      activeChannelSockets[category] = ws;
      updateChannel({
        wsUrl: otp.url,
        otpExpiresAt: otp.expiresAt,
        otpUsed: true,
      });
    } catch (err) {
      const isMissingCreds =
        (err instanceof DerivApiClientError &&
          err.code === 'CREDENTIALS_NOT_CONFIGURED') ||
        (err instanceof Error && /not configured/i.test(err.message));

      set((prev) => {
        const nextChannels: Record<DerivAccountCategory, CategorySocketChannel> = {
          ...prev.channels,
          [category]: {
            ...prev.channels[category],
            status: 'ERROR',
            error:
              err instanceof Error ? err.message : 'Unable to authenticate account',
          },
        };
        return {
          channels: nextChannels,
          credentialsMissing: isMissingCreds || prev.credentialsMissing,
          ...syncActiveChannelMirror({
            selectedCategory: prev.selectedCategory,
            channels: nextChannels,
          }),
        };
      });
    }
  },

  connectSelectedAccount: async (overrideAccountId) => {
    const state = get();
    const targetId = overrideAccountId ?? state.selectedAccountId;
    if (!targetId) return;
    const acct = state.accounts.find((a) => a.accountId === targetId);
    const category = acct?.category ?? state.selectedCategory;
    await state.connectCategorySocket(category, targetId);
  },

  connectBothAccountSockets: async () => {
    const { selectedByCategory, accounts, connectCategorySocket } = get();
    const demoId =
      selectedByCategory.demo ||
      accounts.find((a) => a.category === 'demo')?.accountId;
    const realId =
      selectedByCategory.real ||
      accounts.find((a) => a.category === 'real')?.accountId;

    const jobs: Promise<void>[] = [];
    if (demoId) jobs.push(connectCategorySocket('demo', demoId));
    if (realId) jobs.push(connectCategorySocket('real', realId));
    await Promise.all(jobs);
  },

  disconnectCategorySocket: (category) => {
    closeCategorySocket(category);
    set((prev) => {
      const nextChannels: Record<DerivAccountCategory, CategorySocketChannel> = {
        ...prev.channels,
        [category]: {
          ...prev.channels[category],
          status: 'CLOSED',
          message: `${category.toUpperCase()} account WebSocket disconnected.`,
        },
      };
      return {
        channels: nextChannels,
        ...syncActiveChannelMirror({
          selectedCategory: prev.selectedCategory,
          channels: nextChannels,
        }),
      };
    });
  },

  disconnectAccountSocket: () => {
    const category = get().selectedCategory;
    get().disconnectCategorySocket(category);
  },
}));
