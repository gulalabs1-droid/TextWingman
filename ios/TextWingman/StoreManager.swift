import Foundation
import StoreKit

/// Manages StoreKit 2 in-app purchases
@MainActor
final class StoreManager: ObservableObject {
    static let shared = StoreManager()
    
    @Published var products: [Product] = []
    @Published var purchasedProductIDs: Set<String> = []
    @Published var isLoading = false
    @Published var error: String?
    
    // Product identifiers
    static let pass7ID = "app.textwingman.pass7"
    static let proMonthlyID = "app.textwingman.pro.monthly"
    static let proAnnualID = "app.textwingman.pro.annual"
    
    static let allProductIDs: Set<String> = [pass7ID, proMonthlyID, proAnnualID]
    
    private var updateListenerTask: Task<Void, Error>?
    
    private init() {
        updateListenerTask = listenForTransactions()
        
        Task {
            await loadProducts()
            await updatePurchasedProducts()
        }
    }
    
    deinit {
        updateListenerTask?.cancel()
    }
    
    // MARK: - Product Loading
    
    func loadProducts() async {
        isLoading = true
        defer { isLoading = false }
        
        do {
            let storeProducts = try await Product.products(for: Self.allProductIDs)
            products = storeProducts.sorted { $0.price < $1.price }
        } catch {
            self.error = "Failed to load products: \(error.localizedDescription)"
        }
    }
    
    // MARK: - Purchase
    
    func purchase(_ product: Product) async throws -> Transaction? {
        isLoading = true
        error = nil
        defer { isLoading = false }
        
        let result = try await product.purchase()
        
        switch result {
        case .success(let verification):
            let transaction = try checkVerified(verification)
            await updatePurchasedProducts()
            await transaction.finish()
            
            // Verify with backend
            await verifyWithBackend(transaction)
            
            return transaction
            
        case .userCancelled:
            return nil
            
        case .pending:
            error = "Purchase is pending approval"
            return nil
            
        @unknown default:
            return nil
        }
    }
    
    // MARK: - Restore Purchases
    
    func restorePurchases() async {
        isLoading = true
        error = nil
        defer { isLoading = false }
        
        do {
            try await AppStore.sync()
            await updatePurchasedProducts()
        } catch {
            self.error = "Failed to restore purchases: \(error.localizedDescription)"
        }
    }
    
    // MARK: - Transaction Verification
    
    private func checkVerified<T>(_ result: VerificationResult<T>) throws -> T {
        switch result {
        case .unverified:
            throw StoreError.failedVerification
        case .verified(let safe):
            return safe
        }
    }
    
    private func updatePurchasedProducts() async {
        var purchased: Set<String> = []
        
        for await result in Transaction.currentEntitlements {
            do {
                let transaction = try checkVerified(result)
                
                // Check if subscription is still active
                if let expirationDate = transaction.expirationDate {
                    if expirationDate > Date() {
                        purchased.insert(transaction.productID)
                    }
                } else {
                    // Non-expiring product (7-day pass checked via backend)
                    purchased.insert(transaction.productID)
                }
            } catch {
                // Skip unverified transactions
            }
        }
        
        purchasedProductIDs = purchased
    }
    
    private func listenForTransactions() -> Task<Void, Error> {
        return Task.detached {
            for await result in Transaction.updates {
                do {
                    let transaction = try await self.checkVerified(result)
                    await self.updatePurchasedProducts()
                    await self.verifyWithBackend(transaction)
                    await transaction.finish()
                } catch {
                    // Transaction verification failed
                }
            }
        }
    }
    
    // MARK: - Backend Verification
    
    private func verifyWithBackend(_ transaction: Transaction) async {
        guard let token = AuthManager.shared.accessToken else { return }
        
        // Get the JWS representation
        guard let jwsRepresentation = transaction.jsonRepresentation.base64EncodedString().data(using: .utf8) else {
            return
        }
        
        let url = URL(string: "https://textwingman.app/api/apple/verify-receipt")!
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        
        // For StoreKit 2, we send the original transaction data
        let body: [String: Any] = [
            "signedTransaction": String(data: transaction.jsonRepresentation, encoding: .utf8) ?? "",
            "productId": transaction.productID,
            "transactionId": String(transaction.id),
            "originalTransactionId": String(transaction.originalID),
            "purchaseDate": transaction.purchaseDate.timeIntervalSince1970 * 1000,
            "expirationDate": transaction.expirationDate?.timeIntervalSince1970 ?? 0 * 1000
        ]
        
        request.httpBody = try? JSONSerialization.data(withJSONObject: body)
        
        do {
            let (_, response) = try await URLSession.shared.data(for: request)
            if let httpResponse = response as? HTTPURLResponse, httpResponse.statusCode != 200 {
                print("Backend verification failed: \(httpResponse.statusCode)")
            }
        } catch {
            print("Backend verification error: \(error)")
        }
    }
    
    // MARK: - Helpers
    
    var isPro: Bool {
        !purchasedProductIDs.isEmpty
    }
    
    func product(for id: String) -> Product? {
        products.first { $0.id == id }
    }
    
    var pass7Product: Product? { product(for: Self.pass7ID) }
    var monthlyProduct: Product? { product(for: Self.proMonthlyID) }
    var annualProduct: Product? { product(for: Self.proAnnualID) }
}

enum StoreError: LocalizedError {
    case failedVerification
    case unknown
    
    var errorDescription: String? {
        switch self {
        case .failedVerification:
            return "Transaction verification failed"
        case .unknown:
            return "An unknown error occurred"
        }
    }
}

// MARK: - Product Extensions

extension Product {
    var localizedPricePerMonth: String? {
        guard let subscription = self.subscription else { return nil }
        
        let monthlyPrice: Decimal
        switch subscription.subscriptionPeriod.unit {
        case .year:
            monthlyPrice = price / 12
        case .month:
            monthlyPrice = price / Decimal(subscription.subscriptionPeriod.value)
        default:
            return nil
        }
        
        let formatter = NumberFormatter()
        formatter.numberStyle = .currency
        formatter.locale = priceFormatStyle.locale
        return formatter.string(from: monthlyPrice as NSNumber)
    }
    
    var subscriptionPeriodText: String {
        guard let subscription = self.subscription else { return "" }
        
        switch subscription.subscriptionPeriod.unit {
        case .day:
            return subscription.subscriptionPeriod.value == 7 ? "7 days" : "\(subscription.subscriptionPeriod.value) day(s)"
        case .week:
            return "\(subscription.subscriptionPeriod.value) week(s)"
        case .month:
            return subscription.subscriptionPeriod.value == 1 ? "month" : "\(subscription.subscriptionPeriod.value) months"
        case .year:
            return "year"
        @unknown default:
            return ""
        }
    }
    
    var hasIntroductoryOffer: Bool {
        subscription?.introductoryOffer != nil
    }
    
    var introductoryOfferPrice: String? {
        guard let offer = subscription?.introductoryOffer else { return nil }
        return offer.displayPrice
    }
}
