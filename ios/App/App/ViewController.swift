import UIKit
import WebKit
import AVFoundation
import Capacitor
import StoreKit

// Capacitor's bridge script (native-bridge.js) asks the native side whether
// its optional CapacitorCookies and CapacitorHttp plugins are enabled by
// calling window.prompt() synchronously while the page loads. Starting with
// iOS 27, WebKit blanks a web view that shows a JavaScript dialog before its
// first paint - so the app launched to a permanently white screen.
//
// PitchPop enables neither plugin, so the answer is always "false". This
// script runs before Capacitor's (user scripts run in the order they're
// added, and the bridge adds its own only after this web view is created)
// and answers those two questions directly, so no prompt() ever reaches
// WebKit. Every other prompt() call passes through untouched. Once a
// Capacitor release stops using prompt() at startup, this can be removed.
//
// It also registers PitchPop's own native plugin (the practice timer's
// Lock Screen Live Activity, PracticeActivityPlugin.swift).
class ViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(RateAppPlugin())
        bridge?.registerPluginInstance(PracticeActivityPlugin())
        bridge?.registerPluginInstance(DeviceVolumePlugin())
        // PitchPop is laid out to fit the screen like a native app: the
        // web view itself never pans, bounces or zooms (scrolling is also
        // off in capacitor.config.json). Screens with more content than
        // fits still scroll inside the page.
        webView?.scrollView.bounces = false
        webView?.scrollView.alwaysBounceVertical = false
        webView?.scrollView.alwaysBounceHorizontal = false
        webView?.scrollView.pinchGestureRecognizer?.isEnabled = false
        // Swiping from the left edge goes back to the previous screen
        // (src/screenHistory.js keeps the web view's history in step with
        // PitchPop's screens).
        webView?.allowsBackForwardNavigationGestures = true
    }

    override func webView(with frame: CGRect, configuration: WKWebViewConfiguration) -> WKWebView {
        let source = """
        (function () {
          var nativePrompt = window.prompt;
          window.prompt = function (message, defaultValue) {
            try {
              var payload = JSON.parse(message);
              if (payload && (payload.type === 'CapacitorCookies.isEnabled' || payload.type === 'CapacitorHttp')) {
                return 'false';
              }
            } catch (e) {}
            return nativePrompt.call(window, message, defaultValue);
          };
        })();
        """
        let script = WKUserScript(source: source, injectionTime: .atDocumentStart, forMainFrameOnly: true)
        configuration.userContentController.addUserScript(script)
        // Whether something else (Spotify, the car's music over CarPlay) is
        // already playing when PitchPop opens. If so, its little opening jingle
        // is skipped (src/openingSound.js), so just opening PitchPop doesn't
        // stop the music or take over the car's screen.
        let otherAudio = AVAudioSession.sharedInstance().isOtherAudioPlaying
        let audioScript = WKUserScript(
            source: "window.__otherAudioAtLaunch = \(otherAudio ? "true" : "false");",
            injectionTime: .atDocumentStart,
            forMainFrameOnly: true
        )
        configuration.userContentController.addUserScript(audioScript)
        return super.webView(with: frame, configuration: configuration)
    }
}

// Apple's own "Enjoying PitchPop?" star rating box (src/rateApp.js). Apple
// decides whether it really shows: at most three times a year per person,
// and never in TestFlight builds.
@objc(RateAppPlugin)
public class RateAppPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "RateAppPlugin"
    public let jsName = "RateApp"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "ask", returnType: CAPPluginReturnPromise),
    ]

    @objc func ask(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let scene = self.bridge?.viewController?.view.window?.windowScene else {
                call.resolve(["asked": false])
                return
            }
            if #available(iOS 16.0, *) {
                AppStore.requestReview(in: scene)
            } else {
                SKStoreReviewController.requestReview(in: scene)
            }
            call.resolve(["asked": true])
        }
    }
}
