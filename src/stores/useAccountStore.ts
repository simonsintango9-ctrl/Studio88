import { create } from 'zustand';
import {
  connectDerivAccount,
  fetchDerivAccounts,
  type DerivAccountCategory,
  type DerivAccountSummary,
} from '../services/deriv/accountsClient';

export type OtpSocketStatus = 'IDLE' | 'CONNECTING' | 'OPEN' | 'CLOSED' | 'ERROR';

let activeAccountWs: WebSocket | null = null;

interface AccountState {
  accounts: DerivAccountSummary[];
  selectedCategory: DerivAccountCategory;
  selectedAccountId: string;
  isLoadingAccounts: boolean;
  hasLoadedAccounts: boolean;
  accountsError: string | null;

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

  loadAccounts: () => Promise<void>;
  selectCategory: (category: DerivAccountCategory) => void;
  selectAccountId: (accountId: string) => void;
  connectSelectedAccount: (overrideAccountId?: string) => Promise<void>;
  disconnectAccountSocket: () => void;
}

export const useAccountStore = create<AccountState>((set, get) => ({
  accounts: [],
  selectedCategory: 'demo',
  selectedAccountId: '',
  isLoadingAccounts: false,
  hasLoadedAccounts: false,
  accountsError: null,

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

  loadAccounts: async () => {
    set({ isLoadingAccounts: true, accountsError: null });
    try {
      const { accounts } = await fetchDerivAccounts();
      const state = get();
      const currentSelected = accounts.find(
        (a) => a.accountId === state.selectedAccountId,
      );

      let nextCategory = state.selectedCategory;
      let nextSelectedId = currentSelected ? currentSelected.accountId : '';

      if (!nextSelectedId && accounts.length > 0) {
        const inCategory = accounts.find((a) => a.category === nextCategory);
        if (inCategory) {
          nextSelectedId = inCategory.accountId;
        } else {
          nextCategory = accounts[0].category;
          nextSelectedId = accounts[0].accountId;
        }
      } else if (currentSelected) {
        nextCategory = currentSelected.category;
      }

      set({
        accounts,
        selectedCategory: nextCategory,
        selectedAccountId: nextSelectedId,
        hasLoadedAccounts: true,
        isLoadingAccounts: false,
      });
    } catch (err) {
      set({
        accountsError:
          err instanceof Error ? err.message : 'Unable to fetch Deriv accounts',
        isLoadingAccounts: false,
      });
    }
  },

  selectCategory: (category) => {
    const { accounts, selectedAccountId } = get();
    const matching = accounts.filter((a) => a.category === category);
    const keepCurrent = matching.some((a) => a.accountId === selectedAccountId);
    const nextSelectedId = keepCurrent
      ? selectedAccountId
      : matching[0]?.accountId ?? '';
    set({
      selectedCategory: category,
      selectedAccountId: nextSelectedId,
      otpError: null,
    });
  },

  selectAccountId: (accountId) => {
    const match = get().accounts.find((a) => a.accountId === accountId);
    set({
      selectedAccountId: accountId,
      selectedCategory: match ? match.category : get().selectedCategory,
      otpError: null,
    });
  },

  connectSelectedAccount: async (overrideAccountId) => {
    const targetId = overrideAccountId ?? get().selectedAccountId;
    if (!targetId) return;

    if (activeAccountWs) {
      activeAccountWs.close();
      activeAccountWs = null;
    }

    set({
      isConnectingOtp: true,
      otpError: null,
      socketMessage: null,
      socketStatus: 'CONNECTING',
    });

    try {
      const accountMeta = get().accounts.find((a) => a.accountId === targetId);
      const initialNumBalance =
        accountMeta?.balance !== null && accountMeta?.balance !== undefined
          ? Number(accountMeta.balance)
          : NaN;

      const { ws, otp } = await connectDerivAccount(targetId, {
        onOpen: () => {
          set({
            socketStatus: 'OPEN',
            connectedAccountId: targetId,
            liveCurrency:
              accountMeta && accountMeta.currency !== '—'
                ? accountMeta.currency
                : get().liveCurrency,
            liveBalance: Number.isFinite(initialNumBalance)
              ? initialNumBalance
              : get().liveBalance,
            socketMessage: `Deriv account ${targetId} connected (balance subscribed).`,
          });
        },
        onBalance: (update) => {
          set({
            liveBalance: update.balance,
            liveCurrency: update.currency || get().liveCurrency,
            connectedAccountId: update.loginid || targetId,
            lastBalanceUpdateAt: Date.now(),
          });
        },
        onApiError: (message) => {
          set({
            otpError: message,
          });
        },
        onError: () => {
          set({
            socketStatus: 'ERROR',
            socketMessage: 'Authenticated WebSocket handshake failed or OTP expired.',
          });
        },
        onClose: (code) => {
          if (activeAccountWs === ws) {
            activeAccountWs = null;
          }
          set((prev) => ({
            socketStatus: prev.socketStatus === 'ERROR' ? 'ERROR' : 'CLOSED',
            socketMessage: `Authenticated WebSocket closed (code ${code}). Request a fresh OTP to reconnect.`,
          }));
        },
      });

      activeAccountWs = ws;
      set({
        otpExpiresAt: otp.expiresAt,
        otpUsed: true,
        isConnectingOtp: false,
      });
    } catch (err) {
      set({
        isConnectingOtp: false,
        socketStatus: 'ERROR',
        otpError:
          err instanceof Error ? err.message : 'Unable to authenticate account',
      });
    }
  },

  disconnectAccountSocket: () => {
    if (activeAccountWs) {
      activeAccountWs.close();
      activeAccountWs = null;
    }
    set({
      socketStatus: 'CLOSED',
      socketMessage: 'Authenticated account WebSocket disconnected.',
    });
  },
}));
