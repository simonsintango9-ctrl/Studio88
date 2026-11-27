import { create } from 'zustand';
import {
  connectDerivAccount,
  DerivApiClientError,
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
        credentialsMissing: false,
      });

      const shouldAutoConnect =
        options.autoConnect !== false &&
        Boolean(nextSelectedId) &&
        state.socketStatus !== 'OPEN' &&
        state.socketStatus !== 'CONNECTING';

      if (shouldAutoConnect) {
        void get().connectSelectedAccount(nextSelectedId);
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
    const { accounts, selectedAccountId, connectedAccountId, socketStatus } = get();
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
    if (
      nextSelectedId &&
      (nextSelectedId !== connectedAccountId || socketStatus !== 'OPEN')
    ) {
      void get().connectSelectedAccount(nextSelectedId);
    }
  },

  selectAccountId: (accountId) => {
    const { accounts, connectedAccountId, socketStatus } = get();
    const match = accounts.find((a) => a.accountId === accountId);
    set({
      selectedAccountId: accountId,
      selectedCategory: match ? match.category : get().selectedCategory,
      otpError: null,
    });
    if (
      accountId &&
      (accountId !== connectedAccountId || socketStatus !== 'OPEN')
    ) {
      void get().connectSelectedAccount(accountId);
    }
  },

  connectSelectedAccount: async (overrideAccountId) => {
    const targetId = overrideAccountId ?? get().selectedAccountId;
    if (!targetId) return;

    if (activeAccountWs) {
      activeAccountWs.onclose = null;
      activeAccountWs.onerror = null;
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
      const isMissingCreds =
        (err instanceof DerivApiClientError &&
          err.code === 'CREDENTIALS_NOT_CONFIGURED') ||
        (err instanceof Error && /not configured/i.test(err.message));

      set({
        isConnectingOtp: false,
        socketStatus: 'ERROR',
        credentialsMissing: isMissingCreds || get().credentialsMissing,
        otpError:
          err instanceof Error ? err.message : 'Unable to authenticate account',
      });
    }
  },

  disconnectAccountSocket: () => {
    if (activeAccountWs) {
      activeAccountWs.onclose = null;
      activeAccountWs.onerror = null;
      activeAccountWs.close();
      activeAccountWs = null;
    }
    set({
      socketStatus: 'CLOSED',
      socketMessage: 'Authenticated account WebSocket disconnected.',
    });
  },
}));
