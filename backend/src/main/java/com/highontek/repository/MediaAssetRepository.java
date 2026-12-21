package com.highontek.repository;

import com.highontek.model.entity.MediaAsset;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface MediaAssetRepository extends JpaRepository<MediaAsset, String> {
    List<MediaAsset> findByStatusOrderByDeletedAtDesc(String status);
    List<MediaAsset> findByItemIdAndStatusOrderByCreatedAtDesc(String itemId, String status);
    Optional<MediaAsset> findFirstByUrl(String url);
}
