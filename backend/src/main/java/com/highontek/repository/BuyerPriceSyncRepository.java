package com.highontek.repository;

import com.highontek.model.entity.BuyerPriceSync;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface BuyerPriceSyncRepository extends JpaRepository<BuyerPriceSync, Long> {

    Optional<BuyerPriceSync> findByBuyerIdAndItemId(String buyerId, String itemId);

    List<BuyerPriceSync> findByBuyerId(String buyerId);

    List<BuyerPriceSync> findByItemId(String itemId);
}
