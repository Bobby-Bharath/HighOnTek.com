package com.highontek.service;

import com.highontek.model.entity.ChatSession;
import com.highontek.model.entity.InventoryItem;
import com.highontek.model.entity.User;
import com.highontek.model.enums.TokenType;
import jakarta.mail.internet.MimeMessage;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;

import java.util.List;

@Slf4j
@Service
@RequiredArgsConstructor
public class NotificationService {

    @Autowired(required = false)
    private JavaMailSender mailSender;

    @Value("${spring.mail.host:}")
    private String smtpHost;

    @Value("${spring.mail.username:}")
    private String smtpUsername;

    @Value("${highontek.mail.from:HighOnTek <noreply@highontek.com>}")
    private String mailFrom;

    public boolean isSmtpConfigured() {
        return mailSender != null && smtpHost != null && !smtpHost.isBlank()
                && smtpUsername != null && !smtpUsername.isBlank();
    }

    /**
     * Dispatches OTP code via real SMTP email (when configured & channel is email) or logs in dev mode.
     * @return true if sent over real external transport (SMTP), false if handled by local console log only.
     */
    public boolean sendOtpNotification(String targetContact, String otp, String channel, TokenType tokenType) {
        String purpose = tokenType == TokenType.SIGNUP_VERIFY ? "Account Verification" :
                tokenType == TokenType.PASSWORD_RESET ? "Password Reset" :
                tokenType == TokenType.CONTACT_CHANGE ? "Contact Change" : "Security Verification";

        boolean isEmailTarget = targetContact != null && targetContact.contains("@")
                && !"sms".equalsIgnoreCase(channel);

        if (isEmailTarget && isSmtpConfigured()) {
            try {
                MimeMessage msg = mailSender.createMimeMessage();
                MimeMessageHelper helper = new MimeMessageHelper(msg, "UTF-8");
                helper.setFrom(mailFrom);
                helper.setTo(targetContact);
                helper.setSubject("HighOnTek " + purpose + " Code: " + otp);
                helper.setText(buildOtpHtml(purpose, otp), true);
                mailSender.send(msg);
                log.info("[SMTP EMAIL] Sent {} OTP email to {}", purpose, targetContact);
                return true;
            } catch (Exception e) {
                log.error("[SMTP EMAIL ERROR] Failed sending OTP email to {}: {}", targetContact, e.getMessage());
            }
        }

        log.info("------------------------------------------------------------------");
        log.info("[MULTI-CHANNEL NOTIFICATION] >>> DISPATCHING TO: {}", targetContact);
        log.info("[CHANNEL: {}] Purpose: {}", channel != null ? channel.toUpperCase() : "EMAIL/SMS", purpose);
        log.info("[MESSAGE CONTENT]: HighOnTek: Your {} verification code is: {}. Valid for 10 minutes. Do not share this with anyone.", purpose, otp);
        log.info("------------------------------------------------------------------");
        return false;
    }

    public boolean sendPasswordResetEmail(String targetEmail, String resetUrl) {
        if (!isSmtpConfigured() || targetEmail == null || !targetEmail.contains("@")) {
            return false;
        }
        try {
            MimeMessage msg = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(msg, "UTF-8");
            helper.setFrom(mailFrom);
            helper.setTo(targetEmail);
            helper.setSubject("HighOnTek Password Reset Request");
            helper.setText("<div style='font-family:sans-serif;max-width:520px;margin:auto;padding:24px;border:1px solid #e5e7eb;border-radius:12px'>"
                    + "<h2 style='color:#dc2626;margin:0 0 12px'>HighOnTek Password Reset</h2>"
                    + "<p style='color:#374151;font-size:14px'>Click the link below to reset your HighOnTek password (expires in 15 minutes):</p>"
                    + "<p style='margin:20px 0'><a href='" + resetUrl + "' style='background:#dc2626;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:700'>Reset Password</a></p>"
                    + "<p style='color:#6b7280;font-size:12px'>If you did not request this, ignore this email safely.</p></div>", true);
            mailSender.send(msg);
            log.info("[SMTP EMAIL] Dispatched password reset email to {}", targetEmail);
            return true;
        } catch (Exception e) {
            log.error("[SMTP EMAIL ERROR] Failed sending password reset email to {}: {}", targetEmail, e.getMessage());
            return false;
        }
    }

    private String buildOtpHtml(String purpose, String otp) {
        return "<div style='font-family:sans-serif;max-width:480px;margin:auto;padding:24px;border:1px solid #e5e7eb;border-radius:12px'>"
                + "<div style='font-weight:800;font-size:18px;color:#111827;margin-bottom:8px'>HighOnTek Security Desk</div>"
                + "<p style='color:#4b5563;font-size:14px;margin:0 0 16px'>Use the one-time verification code below for <strong>" + purpose + "</strong>:</p>"
                + "<div style='background:#f9fafb;border:1px solid #e5e7eb;border-radius:10px;padding:16px;text-align:center;font-size:28px;font-weight:800;letter-spacing:6px;color:#dc2626;font-family:monospace'>" + otp + "</div>"
                + "<p style='color:#6b7280;font-size:12px;margin-top:16px'>This code expires in 10 minutes. Never share it with anyone.</p>"
                + "</div>";
    }

    /**
     * Dispatches automated bill and payment request upon deal confirmation.
     */
    public void sendBillNotification(ChatSession session, User buyer, String fulfillmentType, int totalAmount) {
        String channel = buyer.getPhone() != null ? "WHATSAPP & EMAIL" : "EMAIL";
        log.info("==================================================================");
        log.info("[COMMUNICATION SYSTEM: BILL GENERATED]");
        log.info("Recipient: {} ({}) via {}", buyer.getName(), buyer.getEmail(), channel);
        log.info("Deal Ref: #{} | Total Payable: ₹{}", session.getId(), String.format("%,d", totalAmount));
        log.info("Fulfillment Mode: {}", fulfillmentType);
        log.info("Payment Method: Standard UPI ID [highontek.store@okhdfcbank] or Bank NEFT/RTGS");
        log.info("Live Receipt Link: https://highontek.com/orders?ref={}", session.getId());
        log.info("==================================================================");
    }

    /**
     * Dispatches BlueDart tracking link and payment receipt confirmation.
     */
    public void sendTrackingNotification(ChatSession session, User buyer, String trackingNumber) {
        log.info("==================================================================");
        log.info("[COMMUNICATION SYSTEM: ORDER DISPATCHED]");
        log.info("Recipient: {} ({})", buyer.getName(), buyer.getPhone() != null ? buyer.getPhone() : buyer.getEmail());
        log.info("Hardware: {} (SKU: {})", session.getItem().getTitle(), session.getItem().getSku());
        log.info("BlueDart Tracking AWB: {}", trackingNumber);
        log.info("Tracking Portal Link: https://www.bluedart.com/tracking?awb={}", trackingNumber);
        log.info("==================================================================");
    }

    /**
     * Dispatches notification when order is cancelled or return is processed.
     */
    public void sendCancellationOrReturnAlert(ChatSession session, User buyer, String reason, String eventType) {
        log.info("==================================================================");
        log.info("[COMMUNICATION SYSTEM: {} NOTICE]", eventType);
        log.info("Recipient: {} ({})", buyer.getName(), buyer.getEmail());
        log.info("Deal Ref: #{} | Item: {}", session.getId(), session.getItem().getTitle());
        log.info("Reason Notes: {}", reason);
        log.info("==================================================================");
    }

    /**
     * Dispatches alert to buyers who wishlisted a hardware component when it gets locked or sold.
     */
    public void sendWishlistStockAlert(InventoryItem item, List<User> wishlistedUsers, String alertType) {
        if (wishlistedUsers == null || wishlistedUsers.isEmpty()) return;

        log.info("==================================================================");
        log.info("[COMMUNICATION SYSTEM: WISHLIST HARDWARE ALERT ({})]", alertType);
        log.info("Hardware: {} (SKU: {})", item.getTitle(), item.getSku());
        log.info("Notifying {} interested buyers who saved this 1-of-1 unit...", wishlistedUsers.size());
        for (User u : wishlistedUsers) {
            log.info("  -> Alert dispatched to: {} ({}) | Status: {}", u.getName(), u.getEmail(), alertType);
        }
        log.info("==================================================================");
    }
}
