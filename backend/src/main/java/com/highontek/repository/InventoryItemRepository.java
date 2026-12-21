package com.highontek.repository;

import com.highontek.model.entity.InventoryItem;
import com.highontek.model.enums.ItemStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface InventoryItemRepository extends JpaRepository<InventoryItem, String> {

    Optional<InventoryItem> findBySku(String sku);

    List<InventoryItem> findByCategory(String category);

    List<InventoryItem> findByStatus(ItemStatus status);

    List<InventoryItem> findByStatusInOrderByCreatedAtDesc(List<ItemStatus> statuses);

    List<InventoryItem> findByBatchGroup(String batchGroup);

    @Query("SELECT DISTINCT i.batchGroup FROM InventoryItem i WHERE i.batchGroup IS NOT NULL AND i.batchGroup != ''")
    List<String> findDistinctBatchGroups();

    @Query("SELECT DISTINCT i.brand FROM InventoryItem i WHERE i.brand IS NOT NULL AND i.brand != '' ORDER BY i.brand ASC")
    List<String> findDistinctBrands();

    @Query("SELECT i FROM InventoryItem i WHERE " +
           "(:category IS NULL OR UPPER(i.category) = UPPER(:category)) AND " +
           "(:status IS NULL OR i.status = :status) AND " +
           "(:search IS NULL OR LOWER(i.title) LIKE LOWER(CONCAT('%', :search, '%')) OR LOWER(i.sku) LIKE LOWER(CONCAT('%', :search, '%')) OR LOWER(i.brand) LIKE LOWER(CONCAT('%', :search, '%'))) " +
           "ORDER BY i.createdAt DESC")
    List<InventoryItem> searchInventory(@Param("category") String category,
                                        @Param("status") ItemStatus status,
                                        @Param("search") String search);
}
