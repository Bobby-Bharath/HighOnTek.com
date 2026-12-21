package com.highontek.service.impl;

import com.highontek.service.MediaStorageService;
import jakarta.annotation.PostConstruct;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;

@Service
public class LocalDiskMediaStorageService implements MediaStorageService {

    @Value("${highontek.media.upload-dir:./uploads}")
    private String uploadDir;

    private Path rootPath;

    @PostConstruct
    public void init() throws IOException {
        this.rootPath = Paths.get(uploadDir).toAbsolutePath().normalize();
        Files.createDirectories(rootPath.resolve("items"));
        Files.createDirectories(rootPath.resolve("recycle-bin"));
    }

    private Path resolveSafe(String key) {
        Path resolved = rootPath.resolve(key).normalize();
        if (!resolved.startsWith(rootPath)) {
            throw new SecurityException("Invalid storage path traversal attempt");
        }
        return resolved;
    }

    @Override
    public StoredFile storeActive(String folder, String filename, MultipartFile file) throws IOException {
        String key = ("items/" + folder + "/" + filename).replaceAll("/{2,}", "/");
        Path dest = resolveSafe(key);
        Files.createDirectories(dest.getParent());
        Files.copy(file.getInputStream(), dest, StandardCopyOption.REPLACE_EXISTING);
        long size = Files.size(dest);
        return new StoredFile(key, "/uploads/" + key, size);
    }

    @Override
    public StoredFile storeActiveBytes(String folder, String filename, byte[] bytes) throws IOException {
        String key = ("items/" + folder + "/" + filename).replaceAll("/{2,}", "/");
        Path dest = resolveSafe(key);
        Files.createDirectories(dest.getParent());
        Files.write(dest, bytes);
        return new StoredFile(key, "/uploads/" + key, bytes.length);
    }

    @Override
    public String moveToRecycleBin(String activeStorageKey) throws IOException {
        if (activeStorageKey == null || activeStorageKey.isBlank()) return null;
        Path src = resolveSafe(activeStorageKey);
        String leaf = src.getFileName().toString();
        String trashKey = "recycle-bin/" + System.currentTimeMillis() + "_" + leaf;
        Path dst = resolveSafe(trashKey);
        Files.createDirectories(dst.getParent());
        if (Files.exists(src)) {
            Files.move(src, dst, StandardCopyOption.REPLACE_EXISTING);
        }
        return trashKey;
    }

    @Override
    public String restoreFromRecycleBin(String trashStorageKey, String originalActiveKey) throws IOException {
        if (trashStorageKey == null || trashStorageKey.isBlank()) return originalActiveKey;
        Path src = resolveSafe(trashStorageKey);
        Path dst = resolveSafe(originalActiveKey);
        Files.createDirectories(dst.getParent());
        if (Files.exists(src)) {
            Files.move(src, dst, StandardCopyOption.REPLACE_EXISTING);
        }
        return "/uploads/" + originalActiveKey;
    }

    @Override
    public void purgeFile(String storageKey) throws IOException {
        if (storageKey == null || storageKey.isBlank()) return;
        Path target = resolveSafe(storageKey);
        Files.deleteIfExists(target);
    }

    @Override
    public String publicUrlForTrashKey(String trashStorageKey) {
        return trashStorageKey != null ? "/uploads/" + trashStorageKey : null;
    }
}
