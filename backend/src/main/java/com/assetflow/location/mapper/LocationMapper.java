package com.assetflow.location.mapper;

import com.assetflow.config.CentralMapperConfig;
import com.assetflow.location.dto.LocationResponse;
import com.assetflow.location.entity.Location;
import org.mapstruct.Mapper;

@Mapper(config = CentralMapperConfig.class)
public interface LocationMapper {

    LocationResponse toResponse(Location location);
}
