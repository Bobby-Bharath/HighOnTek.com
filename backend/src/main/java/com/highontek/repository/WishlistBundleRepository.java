package com.highontek.repository;

import com.highontek.model.entity.User;
import com.highontek.model.entity.WishlistBundle;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface WishlistBundleRepository extends JpaRepository<WishlistBundle, String> {

    List<WishlistBundle> findByUserOrderByCreatedAtDesc(User user);
}
