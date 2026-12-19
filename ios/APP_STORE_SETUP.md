# Text Wingman iOS/macOS App Store Setup

## Bundle Identifiers

| Target | Bundle ID |
|--------|-----------|
| iOS App | `app.textwingman.ios` |
| macOS App | `app.textwingman.mac` |
| iOS Tests | `app.textwingman.ios.tests` |
| Share Extension | `app.textwingman.ios.share` |

## App Store Connect - In-App Purchases

### Product IDs

| Product | Product ID | Type | Price |
|---------|------------|------|-------|
| 7-Day Pass | `app.textwingman.pass7` | Non-Renewing Subscription | $4.99 |
| Pro Monthly | `app.textwingman.pro.monthly` | Auto-Renewable Subscription | $12.99/mo |
| Pro Annual | `app.textwingman.pro.annual` | Auto-Renewable Subscription | $99.99/yr |

### Subscription Group

- **Group Name:** Text Wingman Pro
- **Group ID:** `PRO_GROUP_001`

### Introductory Offers

| Product | Offer Type | Price | Duration |
|---------|------------|-------|----------|
| Pro Monthly | Pay As You Go | $6.49 | 1 month |

## App Store Server Notifications

Configure the webhook URL in App Store Connect:

```
Production: https://textwingman.app/api/apple/notifications
Sandbox: https://textwingman.app/api/apple/notifications
```

## Required Environment Variables

### Vercel (Backend)

```bash
# Existing
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key

# Apple (optional, for production JWS verification)
APPLE_ROOT_CA_PUBLIC_KEY=...
```

### iOS App (Info.plist)

```xml
<key>SUPABASE_URL</key>
<string>https://your-project.supabase.co</string>
<key>SUPABASE_ANON_KEY</key>
<string>your-anon-key</string>
```

## Supabase Configuration

### Sign in with Apple

1. Go to Supabase Dashboard → Authentication → Providers
2. Enable "Apple" provider
3. Configure:
   - **Services ID:** `app.textwingman.ios`
   - **Team ID:** Your Apple Developer Team ID
   - **Key ID:** From Apple Developer → Keys
   - **Private Key:** Download from Apple Developer

### Database Schema

Ensure the `entitlements` table has:

```sql
ALTER TABLE entitlements ADD COLUMN IF NOT EXISTS metadata JSONB;
```

## URL Schemes

| Scheme | Purpose |
|--------|---------|
| `textwingman://` | Deep links and auth callbacks |
| `textwingman://auth-callback` | OAuth redirect for Sign in with Apple |

## Privacy Manifest (PrivacyInfo.xcprivacy)

Required API declarations:
- **NSPrivacyAccessedAPICategoryUserDefaults:** Reason `CA92.1` (app functionality)

Collected data types:
- Email address (linked, app functionality)
- User ID (linked, app functionality)
- Purchase history (linked, app functionality)

## App Store Review Checklist

### Guideline 1.2 - User Generated Content
- [x] Report button on AI-generated reply cards

### Guideline 3.1.2 - Subscriptions
- [x] Clear pricing displayed before purchase
- [x] Auto-renewal terms disclosed
- [x] Links to Terms of Service and Privacy Policy
- [x] Restore Purchases functionality

### Guideline 5.1.1 - Data Collection
- [x] In-app account deletion (Account → Delete Account)
- [x] 3 free uses without requiring sign-in

### Guideline 5.1.2 - AI Data Disclosure
- [x] One-time AI consent modal before first generation
- [x] Disclosure that text is processed by OpenAI

## Testing

### StoreKit Testing

1. Open `Products.storekit` in Xcode
2. Set as StoreKit Configuration in scheme
3. Test purchases in Simulator

### Sandbox Testing

1. Create sandbox tester in App Store Connect
2. Sign out of real App Store on device
3. Sign in with sandbox account when prompted

## Build & Archive

```bash
# iOS
xcodebuild -project TextWingman.xcodeproj \
  -scheme TextWingman \
  -destination 'generic/platform=iOS' \
  -archivePath build/TextWingman.xcarchive \
  archive

# macOS
xcodebuild -project TextWingman.xcodeproj \
  -scheme TextWingman \
  -destination 'generic/platform=macOS' \
  -archivePath build/TextWingman-mac.xcarchive \
  archive
```

## Contact

- **Developer:** Gula Labs
- **Website:** https://textwingman.app
- **Support:** support@textwingman.app
