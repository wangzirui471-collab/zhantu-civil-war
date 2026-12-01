package com.zhantu;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;

@SpringBootApplication
@ConfigurationPropertiesScan
public class ZhantuApplication {

    public static void main(String[] args) {
        SpringApplication.run(ZhantuApplication.class, args);
    }
}
