import XCTest
@testable import TextWingman

final class TextWingmanTests: XCTestCase {
    
    func testReplyToneCases() {
        XCTAssertEqual(ReplyTone.allCases.count, 3)
        XCTAssertEqual(ReplyTone.shorter.label, "Keep it short")
        XCTAssertEqual(ReplyTone.spicier.label, "Another angle")
        XCTAssertEqual(ReplyTone.softer.label, "Keep it warm")
    }
    
    func testRelationshipContextCases() {
        XCTAssertEqual(RelationshipContext.allCases.count, 3)
        XCTAssertEqual(RelationshipContext.crush.label, "Dating")
        XCTAssertEqual(RelationshipContext.friend.label, "Friend")
        XCTAssertEqual(RelationshipContext.work.label, "Work")
    }
    
    func testAppModeCases() {
        XCTAssertEqual(AppMode.allCases.count, 4)
        XCTAssertEqual(AppMode.reply.label, "Reply")
        XCTAssertEqual(AppMode.decode.label, "Decode")
        XCTAssertEqual(AppMode.opener.label, "Opener")
        XCTAssertEqual(AppMode.revive.label, "Revive")
    }
    
    func testGeneratedReplyDisplayText() {
        let reply = GeneratedReply(tone: .shorter, text: "original text")
        XCTAssertEqual(reply.displayText, "original text")
        
        var editedReply = GeneratedReply(tone: .shorter, text: "original text", editedText: "edited text")
        XCTAssertEqual(editedReply.displayText, "edited text")
        
        editedReply.editedText = nil
        XCTAssertEqual(editedReply.displayText, "original text")
    }
    
    func testPricingPlans() {
        XCTAssertEqual(PricingPlan.all.count, 3)
        
        XCTAssertEqual(PricingPlan.weekend.id, "weekend")
        XCTAssertEqual(PricingPlan.weekend.price, "$3.99 once")
        
        XCTAssertEqual(PricingPlan.monthly.id, "monthly")
        XCTAssertEqual(PricingPlan.monthly.price, "$12.99/mo")
        
        XCTAssertEqual(PricingPlan.annual.id, "annual")
        XCTAssertEqual(PricingPlan.annual.badge, "Save 36%")
    }
    
    func testDemoReplyExamples() {
        XCTAssertFalse(DemoReply.examples.isEmpty)
        
        for example in DemoReply.examples {
            XCTAssertFalse(example.message.isEmpty)
            XCTAssertEqual(example.replies.count, 3)
            
            let tones = Set(example.replies.map { $0.tone })
            XCTAssertTrue(tones.contains(.shorter))
            XCTAssertTrue(tones.contains(.spicier))
            XCTAssertTrue(tones.contains(.softer))
        }
    }
    
    func testAPIErrorDescriptions() {
        XCTAssertNotNil(APIError.invalidResponse.errorDescription)
        XCTAssertNotNil(APIError.authenticationRequired.errorDescription)
        XCTAssertNotNil(APIError.limitReached.errorDescription)
        XCTAssertNotNil(APIError.invalidImage.errorDescription)
        XCTAssertNotNil(APIError.noTextFound.errorDescription)
        XCTAssertNotNil(APIError.serverError("test").errorDescription)
        
        XCTAssertEqual(
            APIError.serverError("custom error").errorDescription,
            "custom error"
        )
    }
    
    func testAPIErrorEquality() {
        XCTAssertEqual(APIError.limitReached, APIError.limitReached)
        XCTAssertEqual(APIError.invalidResponse, APIError.invalidResponse)
        XCTAssertEqual(
            APIError.serverError("same"),
            APIError.serverError("same")
        )
        XCTAssertNotEqual(
            APIError.serverError("one"),
            APIError.serverError("two")
        )
        XCTAssertNotEqual(APIError.limitReached, APIError.invalidResponse)
    }
    
    func testThemeColors() {
        XCTAssertNotNil(Theme.ink)
        XCTAssertNotNil(Theme.brand)
        XCTAssertNotNil(Theme.cream)
        XCTAssertNotNil(Theme.sage)
    }
    
    func testThemeSpacing() {
        XCTAssertEqual(Theme.Spacing.xs, 4)
        XCTAssertEqual(Theme.Spacing.sm, 8)
        XCTAssertEqual(Theme.Spacing.md, 16)
        XCTAssertEqual(Theme.Spacing.lg, 24)
        XCTAssertEqual(Theme.Spacing.xl, 32)
    }
    
    func testThemeRadius() {
        XCTAssertEqual(Theme.Radius.sm, 8)
        XCTAssertEqual(Theme.Radius.md, 12)
        XCTAssertEqual(Theme.Radius.lg, 16)
        XCTAssertEqual(Theme.Radius.xl, 24)
    }
}
