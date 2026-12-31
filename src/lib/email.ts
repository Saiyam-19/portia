/** Whether text has the shape of an email address, shared by Convex and the sign-in screens. */
export const looksLikeEmail = (text: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)
