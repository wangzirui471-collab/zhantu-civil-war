package com.zhantu.config;

import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.info.License;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * OpenAPI 文档。Swagger UI 位于 /swagger-ui.html。
 */
@Configuration
public class OpenApiConfig {

    @Bean
    public OpenAPI zhantuOpenApi() {
        return new OpenAPI().info(new Info()
                .title("战图 · 统一战区 API")
                .version("1.0.0")
                .description("""
                        战棋规则引擎的 HTTP 编排层。
                        规则与状态由 Node 引擎托管，本服务只做会话编排、统一规范与持久化。
                        """)
                .license(new License().name("非商业历史题材展示")));
    }
}
