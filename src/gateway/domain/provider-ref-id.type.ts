declare const PROVIDER_REF_ID_BRAND: unique symbol;

export type ProviderRefId = string & { readonly [PROVIDER_REF_ID_BRAND]: true };
