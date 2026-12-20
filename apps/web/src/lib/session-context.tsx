import { createContext, useContext } from 'react';
import type { AccountSession } from './api';

export type AccountSessionContextValue = {
  provided: boolean;
  session: AccountSession | null;
  loading: boolean;
};

export const AccountSessionContext = createContext<AccountSessionContextValue>({
  provided: false,
  session: null,
  loading: false,
});

export const CustomerShellContext = createContext<boolean>(false);

export function useProvidedAccountSession() {
  return useContext(AccountSessionContext);
}

export function useInsideCustomerShell() {
  return useContext(CustomerShellContext);
}
