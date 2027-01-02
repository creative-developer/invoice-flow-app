// Where a page stands under the logo of `AccessLayout`. On a phone each has a fixed
// place. On a computer it follows the height of the window: these are the places of the
// design in a window 960 px high, and the logo ends at 72 px
export const pagePlaces = {
  // In the middle, a little above the center
  signIn: "mt-[77px] pb-8 sm:my-auto sm:pt-10 sm:pb-[min(156px,16.25svh)]",
  signUp: "mt-[45px] pb-8 sm:my-auto sm:pt-10 sm:pb-[min(148px,15.42svh)]",
  // From a fixed line down
  reset: "mt-[147px] pb-8 sm:mt-[max(40px,calc(50svh-264px))]",
  resetSent: "mt-[147px] pb-8 sm:mt-[max(40px,calc(50svh-196px))]",
  status: "mt-[207px] pb-8 sm:mt-[max(40px,calc(50svh-188px))]",
}
