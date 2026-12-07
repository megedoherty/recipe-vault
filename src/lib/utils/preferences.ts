import {
  HIDE_PURCHASED_COOKIE,
  PREFER_GRAMS_COOKIE,
  SHOW_DETAILS_COOKIE,
} from '@/constants';

const ONE_YEAR_IN_SECONDS = 60 * 60 * 24 * 365;

function setBooleanCookie(name: string, value: boolean): void {
  document.cookie = `${name}=${value}; path=/; max-age=${ONE_YEAR_IN_SECONDS}`;
}

export function setPreferGramsCookie(preferGrams: boolean): void {
  setBooleanCookie(PREFER_GRAMS_COOKIE, preferGrams);
}

export function setShowDetailsCookie(showDetails: boolean): void {
  setBooleanCookie(SHOW_DETAILS_COOKIE, showDetails);
}

export function setHidePurchasedCookie(hidePurchased: boolean): void {
  setBooleanCookie(HIDE_PURCHASED_COOKIE, hidePurchased);
}
