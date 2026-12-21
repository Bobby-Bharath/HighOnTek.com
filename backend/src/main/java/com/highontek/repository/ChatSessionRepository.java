package com.highontek.repository;

import com.highontek.model.entity.ChatSession;
import com.highontek.model.entity.User;
import com.highontek.model.enums.SessionStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface ChatSessionRepository extends JpaRepository<ChatSession, String> {

    List<ChatSession> findByBuyerId(String buyerId);

    List<ChatSession> findByBuyerOrderByUpdatedAtDesc(User buyer);

    List<ChatSession> findByItemId(String itemId);

    List<ChatSession> findByStatus(SessionStatus status);

    @Query("SELECT cs FROM ChatSession cs WHERE cs.item.id = :itemId AND cs.status NOT IN ('SOLD', 'CLOSED', 'SOLD_TO_OTHER', 'DROPPED', 'CANCELLED', 'RETURNED')")
    List<ChatSession> findActiveSessionsForItem(@Param("itemId") String itemId);

    Optional<ChatSession> findFirstByItemIdAndBuyerIdAndStatusNotIn(
            String itemId, String buyerId, List<SessionStatus> excludedStatuses);
}
