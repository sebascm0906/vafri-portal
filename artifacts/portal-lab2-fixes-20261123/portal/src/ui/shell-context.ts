'use client';
import {createContext,useContext} from 'react';

/** True inside AppShell: its header (account menu «Cambiar acceso») and side menu already offer
 * the portal's navigation, so a screen must not repeat those links in a row of its own. */
export const InShell=createContext(false);
export const useInShell=()=>useContext(InShell);
