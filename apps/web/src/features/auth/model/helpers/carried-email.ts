// The email typed on one access page, for the form on the next one. Only in memory:
// never in an address or in storage, and gone when the page is loaded anew
let email = ""

export function carryEmail(typed: string) {
  email = typed
}

export const getCarriedEmail = () => email
