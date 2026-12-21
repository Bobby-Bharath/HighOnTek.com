package com.highontek.repository;

import com.highontek.model.entity.VerificationToken;
import com.highontek.model.enums.TokenType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Repository
public interface VerificationTokenRepository extends JpaRepository<VerificationToken, String> {

    Optional<VerificationToken> findFirstByTargetContactAndTokenTypeAndConsumedAtIsNullAndExpiresAtAfterOrderByCreatedAtDesc(
            String targetContact, TokenType tokenType, LocalDateTime now
    );

    Optional<VerificationToken> findFirstByTokenAndTokenTypeAndConsumedAtIsNullAndExpiresAtAfter(
            String token, TokenType tokenType, LocalDateTime now
    );

    List<VerificationToken> findByUserIdAndTokenType(String userId, TokenType tokenType);

    List<VerificationToken> findByTargetContactAndTokenType(String targetContact, TokenType tokenType);
}
