package com.highontek.repository;

import com.highontek.model.entity.User;
import com.highontek.model.enums.UserRole;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface UserRepository extends JpaRepository<User, String> {

    Optional<User> findByEmail(String email);

    Optional<User> findByPhone(String phone);

    Optional<User> findByResetPasswordToken(String token);

    boolean existsByEmail(String email);

    boolean existsByPhone(String phone);

    List<User> findByRole(UserRole role);

    List<User> findByUserStatus(com.highontek.model.enums.UserStatus userStatus);

    List<User> findByUserStatusIn(List<com.highontek.model.enums.UserStatus> statuses);

    List<User> findByRoleAndUserStatus(UserRole role, com.highontek.model.enums.UserStatus userStatus);
}
