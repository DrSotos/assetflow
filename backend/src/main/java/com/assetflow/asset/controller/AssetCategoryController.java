package com.assetflow.asset.controller;

import com.assetflow.asset.dto.AssetCategoryResponse;
import com.assetflow.asset.mapper.AssetMapper;
import com.assetflow.asset.repository.AssetCategoryRepository;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/v1/asset-categories")
@RequiredArgsConstructor
@Tag(name = "Asset Categories", description = "Supported IT asset categories")
public class AssetCategoryController {

    private final AssetCategoryRepository categoryRepository;
    private final AssetMapper assetMapper;

    @GetMapping
    @Operation(summary = "List all supported IT asset categories")
    public ResponseEntity<List<AssetCategoryResponse>> listCategories() {
        List<AssetCategoryResponse> categories = categoryRepository.findAllByOrderByNameAsc().stream()
                .map(assetMapper::toCategoryResponse)
                .toList();
        return ResponseEntity.ok(categories);
    }
}
