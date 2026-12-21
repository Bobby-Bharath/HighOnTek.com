package com.highontek.service;

import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;

/**
 * Cloud-ready media storage abstraction.
 * Local disk is active today; swap cleanly with AWS S3 / GCS / OCI Object Storage later.
 */
public interface MediaStorageService {

    record StoredFile(String storageKey, String publicUrl, long sizeBytes) {}

    StoredFile storeActive(String folder, String filename, MultipartFile file) throws IOException;

    StoredFile storeActiveBytes(String folder, String filename, byte[] bytes) throws IOException;

    String moveToRecycleBin(String activeStorageKey) throws IOException;

    String restoreFromRecycleBin(String trashStorageKey, String originalActiveKey) throws IOException;

    void purgeFile(String storageKey) throws IOException;

    String publicUrlForTrashKey(String trashStorageKey);
}
