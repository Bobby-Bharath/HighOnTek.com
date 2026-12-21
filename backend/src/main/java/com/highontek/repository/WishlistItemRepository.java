package com.highontek.repository;

import com.highontek.model.entity.InventoryItem;
import com.highontek.model.entity.User;
import com.highontek.model.entity.WishlistItem;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface WishlistItemRepository extends JpaRepository<WishlistItem, Long> {

    List<WishlistItem> findByUserOrderByCreatedAtDesc(User user);

    List<WishlistItem> findByItem(InventoryItem item);

    @Query("SELECT w.user FROM WishlistItem w WHERE w.item.id = :itemId")
    List<User> findUsersByItemId(@Param("itemId") String itemId);

    Optional<WishlistItem> findByUserAndItem(User user, InventoryItem item);

    boolean existsByUserAndItem(User user, InventoryItem item);

    void deleteByUserAndItem(User user, InventoryItem item);
}
