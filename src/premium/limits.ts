/**
 * The one switch for premium, used by the app and the server. While it is
 * true, everyone has premium. Turn it off only once people can pay for it.
 */
export const FREE_FOR_ALL = true

/**
 * The day premium starts to cost money, such as '2027-02-01'. Set it well before
 * FREE_FOR_ALL goes off: Home then tells everyone, as the terms promise.
 */
export const CHARGE_FROM: string = ''

/** Set-lists anyone can make. Sets made before are always kept. */
export const FREE_SETS = 1
