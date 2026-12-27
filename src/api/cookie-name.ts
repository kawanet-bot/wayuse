// In a URL path "", "." and ".." name nothing of their own: the URL would be another one, where DELETE takes every cookie.
export const isCookieName = (name: string): boolean => !/^\.{0,2}$/.test(name)
