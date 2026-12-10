# Meta Pixel

The existing AWEXEN code loader owns Pixel initialization. Before enabling tracking, inspect the published GTM container for duplicate Meta tags and confirm that it does not initialize the Pixel. Set Meta Pixel ID `1493202736107478` in AWEXEN's analytics settings and review the release switch in `frontend/src/lib/trackingPolicy.ts`. The switch also gates GTM.

The event registry uses standard PageView and Lead and custom WhatsAppClick, CalculatorStarted and CalculatorCompleted. Only successful contact and quote writes trigger Lead. URL and consent checks apply on every emission. The existing policy skips query strings, hashes, unsanitized referrers and dynamic slugs. The remaining registry events need business triggers and acceptance tests. Privacy and cookie disclosure changes are pending. [Meta Pixel setup](https://developers.facebook.com/documentation/meta-pixel/get-started)
