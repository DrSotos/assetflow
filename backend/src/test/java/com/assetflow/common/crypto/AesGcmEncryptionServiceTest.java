package com.assetflow.common.crypto;

import com.assetflow.config.AppProperties;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class AesGcmEncryptionServiceTest {

    private AesGcmEncryptionService encryptionService;

    @BeforeEach
    void setUp() {
        AppProperties properties = new AppProperties(
                null,
                new AppProperties.SecurityProperties("MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=", null),
                null
        );
        encryptionService = new AesGcmEncryptionService(properties);
        encryptionService.init();
    }

    @Test
    void shouldEncryptAndDecryptWithRandomizedIv() {
        String key = "XXXX-YYYY-ZZZZ-1234";

        String encrypted1 = encryptionService.encrypt(key);
        String encrypted2 = encryptionService.encrypt(key);

        assertThat(encrypted1).isNotEqualTo(key).isNotEqualTo(encrypted2);
        assertThat(encryptionService.decrypt(encrypted1)).isEqualTo(key);
        assertThat(encryptionService.decrypt(encrypted2)).isEqualTo(key);
    }
}
