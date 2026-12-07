export const SITE = {
  name: "Coffee Loca",
  email: "hello@coffeeloca.id",
  placeName: "Coffee LOCA Cafe Pokemon Boardgame",
  addressLine: "Jl. T. Amir Hamzah No. 11, Sei Agul",
  addressCity: "Medan Barat, Kota Medan, Sumatera Utara 20114",
  mapsUrl: "https://www.google.com/maps/search/?api=1&query=Coffee+LOCA+Cafe+Pokemon+Boardgame%2C+Jl.+T.+Amir+Hamzah+No.11%2C+Sei+Agul%2C+Medan",
  // opens Google's "write a review" form for the place directly (place id of Coffee LOCA Cafe Pokemon Boardgame)
  reviewUrl: "https://search.google.com/local/writereview?placeid=ChIJsfh_jx0uMTARIX3ACGo6iRM",
  mapsEmbedUrl: "https://maps.google.com/maps?q=Coffee%20LOCA%20Cafe%20Pokemon%20Boardgame%2C%20Jl.%20T.%20Amir%20Hamzah%20No.11%2C%20Sei%20Agul%2C%20Medan&z=16&output=embed",
  // owner's WhatsApp (SAPA KAMI in the navigation menus, WHATSAPP in What Is Happening This Month); same number the wa.link in lib/owner.ts opens
  whatsapp: "628116407772",
  whatsappDisplay: "0811-6407-772",
  // Coffee LOCA WhatsApp in the footer (SAPA KAMI), shown as just "WhatsApp"; same number as on the member card
  footerWhatsapp: "6281818811081",
  // Coffee LOCA on GrabFood (opens the Grab app on phones, grab.com on desktop)
  grabFoodUrl: "https://grab.onelink.me/2695613898?pid=inappsharing&c=IDGFSTI00002gpz&is_retargeting=true&af_dp=grab%3A%2F%2Fopen%3FscreenType%3DGRABFOOD%26sourceID%3DA4pcqCZkS4%26merchantIDs%3DIDGFSTI00002gpz&af_force_deeplink=true&af_web_dp=https%3A%2F%2Fwww.grab.com%2Fdownload",
  // Coffee Loca WhatsApp chat link (WHATSAPP in What Is Happening This Month, contact strip on /store, account verification)
  whatsappLink: "https://wa.link/31ro6k",
  instagram: "https://www.instagram.com/locamart.tcg?fqnt=MXI4c2Z1dWtoczc1eA%3D%3D&utm_source=qr",
  tiktok: "https://www.tiktok.com/@locamart.tcg",
  hours: { open: "07.30", close: "22.30", openMinutes: 7 * 60 + 30, closeMinutes: 22 * 60 + 30 },
} as const;
